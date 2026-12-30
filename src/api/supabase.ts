import { createClient } from '@supabase/supabase-js'
import { authMsg } from '../util'
import type { Api, Profile, PtVideo, Workout, WorkoutComponent, MemberRow, Program, PushStatus } from './types'

export function supabaseApi(url: string, key: string): Api {
  // Hlekkir úr tölvupósti (staðfesting, nýtt lykilorð) koma með #access_token=… í slóðinni.
  // Appið notar #/slóðir, svo við lesum táknin sjálf, tökum þau úr slóðinni og opnum rétta síðu.
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  const ready = (async () => {
    const h = location.hash
    const at = ['access_token=', 'error='].map((k) => h.indexOf(k)).filter((x) => x >= 0)
    if (!at.length) return
    const i = Math.min(...at)
    const q = new URLSearchParams(h.slice(i))
    const recovery = q.get('type') === 'recovery' || h.includes('nytt-lykilord')
    history.replaceState(null, '', location.pathname + location.search + '#/')
    try {
      if (q.get('access_token') && q.get('refresh_token')) {
        const { error } = await sb.auth.setSession({ access_token: q.get('access_token')!, refresh_token: q.get('refresh_token')! })
        if (error) throw error
        if (recovery) sessionStorage.setItem('box800-recovery', '1')
      } else {
        const code = q.get('error_code') ?? ''
        sessionStorage.setItem('box800-auth-notice', /expired|invalid/i.test(code + (q.get('error_description') ?? ''))
          ? 'Hlekkurinn er útrunninn eða hefur þegar verið notaður. Biddu um nýjan.'
          : (q.get('error_description') ?? 'Hlekkurinn virkaði ekki.').replace(/\+/g, ' '))
      }
    } catch {
      sessionStorage.setItem('box800-auth-notice', 'Hlekkurinn er útrunninn eða hefur þegar verið notaður. Biddu um nýjan.')
    }
  })()

  const must = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => {
    if (r.error) throw new Error(r.error.message)
    return r.data as NonNullable<T>
  }
  const rpc = async <T>(fn: string, args?: Record<string, unknown>) => must<T>(await sb.rpc(fn, args) as never)
  const uid = async () => (await sb.auth.getSession()).data.session?.user.id ?? null

  return {
    demo: false,
    async session() { await ready; return (await sb.auth.getSession()).data.session?.user.id ?? null },
    async updatePassword(pw) {
      const { error } = await sb.auth.updateUser({ password: pw })
      if (error) throw new Error(/different from the old/i.test(error.message) ? 'Nýja lykilorðið má ekki vera það sama og það gamla' : /at least/i.test(error.message) ? 'Lykilorðið þarf að vera a.m.k. 8 stafir' : error.message)
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb())
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new Error(authMsg(error.message))
    },
    async signUp(email, password, fullName, extra) {
      const { data, error } = await sb.auth.signUp({
        email, password, options: { data: { full_name: fullName, ...extra }, emailRedirectTo: location.origin + location.pathname },
      })
      if (error) throw new Error(authMsg(error.message))
      // Supabase segir ekki frá því ef netfangið er þegar til, en skilar þá tómum lista
      if (!data.session && data.user && data.user.identities?.length === 0) throw new Error('Þetta netfang er þegar með aðgang. Skráðu þig inn, eða veldu „Gleymt lykilorð?“.')
      return data.session ? 'ok' : 'confirm'
    },
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })
      if (error) throw new Error(authMsg(error.message))
    },
    // Aðeins þetta tæki; aðrir símar og stöðvarskjárinn haldast innskráðir
    async pushKey() { const r = await sb.rpc('push_key'); return r.error ? null : (r.data as string | null) },
    savePushSub: (e, k, a) => rpc('save_push_sub', { p_endpoint: e, p_p256dh: k, p_auth: a }),
    deletePushSub: (e) => rpc('delete_push_sub', { p_endpoint: e }),
    pushTest: (e) => rpc('push_test', { p_endpoint: e }),
    pushSetup: (pub, priv) => rpc('push_setup', { p_public: pub, p_private: priv, p_url: url.replace(/\/$/, '') + '/functions/v1/push' }),
    async pushStatus() { const r = await sb.rpc('push_status'); return r.error ? null : ((r.data as PushStatus[])[0] ?? null) },
    async signOut() { await sb.auth.signOut({ scope: 'local' }) },

    async myProfile() {
      const id = await uid()
      if (!id) return null
      const r = await sb.from('profiles').select('*').eq('auth_id', id).maybeSingle()
      if (r.error) throw new Error(r.error.message)
      if (r.data) {
        const p = r.data as Profile
        // Fæðingardagur og kyn úr nýskráningu fara í prófílinn við fyrstu innskráningu (aldrei yfir það sem er þegar skráð)
        const meta = (await sb.auth.getSession()).data.session?.user.user_metadata ?? {}
        if (meta.birth_date || meta.gender) {
          const patch: Partial<Profile> = {}
          if (meta.birth_date && !p.birth_date) patch.birth_date = meta.birth_date
          if (meta.gender && !p.gender) patch.gender = meta.gender
          const u = Object.keys(patch).length ? await sb.from('profiles').update(patch).eq('id', p.id) : { error: null }
          if (!u.error) { Object.assign(p, patch); await sb.auth.updateUser({ data: { birth_date: null, gender: null } }).catch(() => undefined) }
        }
        return p
      }
      // Innskráð/ur en enginn prófíll (t.d. var eytt): stofna eða tengja aftur
      await sb.rpc('ensure_profile')
      const r2 = await sb.from('profiles').select('*').eq('auth_id', id).maybeSingle()
      return (r2.data as Profile | null) ?? null
    },
    classList: (from, to) => rpc('class_list', { p_from: from.toISOString(), p_to: to.toISOString() }),
    book: (classId, profileId) => rpc('book_class', { p_class: classId, p_profile: profileId ?? null }),
    cancelBooking: (classId, profileId) => rpc('cancel_booking', { p_class: classId, p_profile: profileId ?? null }),
    roster: (classId) => rpc('class_roster', { p_class: classId }),
    setCap: (classId, cap, scope) => rpc('set_class_cap', { p_class: classId, p_cap: cap, p_scope: scope }),
    cancelClass: (classId, cancel, reason) => rpc('cancel_class', { p_class: classId, p_cancel: cancel, p_reason: reason ?? null }),
    setCoach: (classId, coachId) => rpc('set_class_coach', { p_class: classId, p_coach: coachId }),
    checkIn: (classId, profileId, on) => rpc('check_in', { p_class: classId, p_profile: profileId, p_on: on }),
    attendees: (c) => rpc('class_attendees', { p_class: c }),
    waitlist: (c) => rpc('class_waitlist', { p_class: c }),
    selfCheckIn: (c) => rpc('self_check_in', { p_class: c }),
    kioskSignIn: (classId, profileId) => rpc('kiosk_sign_in', { p_class: classId, p_profile: profileId }),
    async staff() {
      return must(await sb.from('profiles').select('*').in('role', ['coach', 'owner']).order('full_name')) as Profile[]
    },
    async programs() { return must(await sb.from('programs').select('*').eq('active', true).order('sort')) },
    async myPrograms() {
      const r = await sb.rpc('my_programs')
      return r.error ? this.programs() : (r.data as Program[]) // 026 ekki komin: sýna öll
    },
    async setProgramLock(id, on) { must(await sb.from('programs').update({ members_only: on }).eq('id', id)) },
    async updateProgramCap(id, cap) { must(await sb.from('programs').update({ default_cap: cap }).eq('id', id)) },
    async workouts(from, to) {
      return must(await sb.from('workouts').select('*').gte('day', from).lte('day', to))
    },
    async saveWorkout(w) {
      const { id: _id, publish_at: _p, ...rest } = w
      void _id; void _p
      must(await sb.from('workouts').upsert(rest, { onConflict: 'program_id,day' }))
    },
    async settings() { return must(await sb.from('settings').select('*').eq('id', 1).single()) },
    async saveSettings(s) { must(await sb.from('settings').update(s).eq('id', 1)) },
    async members() {
      const [list, logins] = await Promise.all([
        rpc<MemberRow[]>('member_overview'),
        sb.from('profiles').select('id').not('auth_id', 'is', null).then((r) => (r.data ?? []) as { id: string }[]),
      ])
      const has = new Set(logins.map((x) => x.id))
      return list.map((m) => ({ ...m, has_login: has.has(m.id) }))
    },
    async createMember(m) {
      must(await sb.from('profiles').insert({ ...m, email: m.email.trim().toLowerCase() }))
    },
    async searchProfiles(q) {
      return must(await sb.from('profiles').select('*').ilike('full_name', `%${q}%`).order('full_name').limit(8)) as Profile[]
    },
    myAttendance: () => rpc('my_attendance'),
    async notifications() {
      const me = await rpc<string>('me')
      return must(await sb.from('notifications').select('*').eq('profile_id', me).order('created_at', { ascending: false }).limit(40))
    },
    async visitLog(f, t) {
      const from = f + 'T00:00:00Z', end = new Date(+new Date(t + 'T00:00:00Z') + 864e5).toISOString(), now = new Date().toISOString()
      const page = (i: number, count?: 'exact') => sb.from('bookings').select('profile_id, classes!inner(program_id, starts_at)', { count })
        .eq('status', 'booked').is('classes.cancelled_at', null).gte('classes.starts_at', from).lt('classes.starts_at', end < now ? end : now).order('id').range(i, i + 999)
      const first = await page(0, 'exact')
      if (first.error) throw new Error(first.error.message)
      // Supabase skilar mest 1000 línum í einu
      const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil((first.count ?? 0) / 1000) - 1) }, (_, k) => page((k + 1) * 1000)))
      return [first, ...rest].flatMap((r) => must(r) as unknown as { profile_id: string; classes: { program_id: number; starts_at: string } }[])
        .map((r) => ({ profile_id: r.profile_id, program_id: r.classes.program_id, starts_at: r.classes.starts_at }))
    },
    insights: (f, t) => rpc('insights', { p_from: f, p_to: t }),
    async insightsSummary(f, t) { const r = await rpc<{ visits: number; active_members: number; no_shows: number; prs: number; classes: number }[]>('insights_summary', { p_from: f, p_to: t }); return r?.[0] ?? null },
    noShowCount: (id) => rpc('no_show_count', { p_profile: id }),
    async sendSupport(what, phone, body) { await rpc('send_support_message', { p_what: what, p_phone: phone, p_body: body }) },
    supportPending: () => rpc('my_support_pending'),
    supportInbox: () => rpc('support_inbox'),
    async supportHandled(id) { await rpc('support_handled', { p_id: id }) },
    myPromos: () => rpc('my_promos'),
    async promoEvent(id, kind) { await rpc('promo_event', { p_id: id, p_kind: kind }) },
    async promos() { return must(await sb.from('promos').select('*').order('created_at', { ascending: false })) },
    async savePromo(p) {
      const { id, ...rest } = p
      if (id) must(await sb.from('promos').update(rest).eq('id', id))
      else must(await sb.from('promos').insert(rest))
    },
    async deletePromo(id) { must(await sb.from('promos').delete().eq('id', id)) },
    promoReach: (plan) => rpc('promo_reach', { p_plan: plan ?? '' }),
    async uploadPromoLogo(img) {
      const path = `samstarf/${Date.now()}.png`
      const up = await sb.storage.from('avatars').upload(path, img, { contentType: img.type || 'image/png', upsert: true })
      if (up.error) throw new Error(up.error.message)
      return sb.storage.from('avatars').getPublicUrl(path).data.publicUrl
    },
    async markNotificationRead(id) { must(await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)) },
    async markNotificationsRead() {
      const me = await rpc<string>('me')
      must(await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('profile_id', me).is('read_at', null))
    },
    async movements() { return must(await sb.from('movements').select('*').eq('active', true).order('sort').order('name')) },
    async addMovement(name) { return must(await sb.from('movements').insert({ name: name.trim() }).select().single()) },
    saveResult: (r) => rpc('save_result', { p: r }),
    deleteResult: (id) => rpc('delete_result', { p_id: id }),
    myComponentResults: (from, to) => rpc('my_component_results', { p_from: from, p_to: to }),
    liftHistory: (m) => rpc('lift_history', { p_movement: m }),
    myLifts: () => rpc('my_lifts'),
    async getProfile(id) { return must(await sb.from('profiles').select('*').eq('id', id).single()) },
    async updateProfile(id, patch) { must(await sb.from('profiles').update(patch).eq('id', id)) },
    async deleteProfile(id) { must(await sb.from('profiles').delete().eq('id', id)) },
    deactivateMember: (id, send) => rpc('deactivate_member', { p_profile: id, p_send: send }),
    memberEmails: (id) => rpc('member_emails', { p_profile: id }),
    async membershipsOf(id) { return must(await sb.from('memberships').select('*').eq('profile_id', id).order('starts_on', { ascending: false })) },
    attendanceOf: (id) => rpc('my_attendance', { p_profile: id }),
    liftsOf: (id) => rpc('my_lifts', { p_profile: id }),
    async addMembership(m) { must(await sb.from('memberships').insert({ ...m, source: 'manual' })) },
    async updateMembership(id, patch) { must(await sb.from('memberships').update(patch).eq('id', id)) },
    myPunchCards: () => rpc('my_punch_cards'),
    hasPt: (id) => rpc('has_pt', id ? { p_profile: id } : {}),
    async ptWorkouts(id, from, to) {
      let qy = sb.from('pt_workouts').select('id, profile_id, day, components, status').gte('day', from).lte('day', to)
      if (id) qy = qy.eq('profile_id', id)
      return (must(await qy) as { id: number; day: string; components: WorkoutComponent[]; status: Workout['status'] }[])
        .map((r) => ({ ...r, program_id: 0, publish_mode: 'now' as const }))
    },
    async ptVideos(id) { return must(await sb.from('pt_videos').select('*').eq('profile_id', id).order('created_at', { ascending: false }).limit(60)) as PtVideo[] },
    async uploadPtVideo(id, day, file, note, onProgress) {
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4'
      const path = `${id}/${day}-${Date.now()}.${ext}`
      // Hlaða upp með framvindu (XHR), svo fólk sjái að eitthvað sé að gerast
      const { data: s } = await sb.auth.getSession()
      await new Promise<void>((ok, bad) => {
        const x = new XMLHttpRequest()
        x.open('POST', `${url}/storage/v1/object/pt-videos/${path}`)
        x.setRequestHeader('Authorization', 'Bearer ' + (s.session?.access_token ?? key))
        x.setRequestHeader('apikey', key)
        x.setRequestHeader('x-upsert', 'false')
        x.setRequestHeader('Content-Type', file.type || 'video/mp4')
        x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total) }
        x.onload = () => (x.status < 300 ? ok() : bad(new Error(x.status === 413 || /413|too large|exceeded/i.test(x.responseText) ? 'Myndbandið er of stórt (mest 50 MB). Prófaðu styttra myndband.' : 'Gat ekki hlaðið myndbandinu upp')))
        x.onerror = () => bad(new Error('Tenging rofnaði. Reyndu aftur.'))
        x.send(file)
      })
      must(await sb.from('pt_videos').insert({ profile_id: id, day, path, note: note.trim() || null, size_bytes: file.size }))
    },
    async ptVideoUrl(path) {
      const r = await sb.storage.from('pt-videos').createSignedUrl(path, 3600)
      if (r.error) throw new Error(r.error.message)
      return r.data.signedUrl
    },
    async ptVideoFeedback(id, text) { await rpc('pt_video_feedback', { p_id: id, p_text: text }) },
    async ptVideoSeen(id) { await rpc('pt_video_seen', { p_id: id }) },
    async deletePtVideo(v) {
      await sb.storage.from('pt-videos').remove([v.path])
      must(await sb.from('pt_videos').delete().eq('id', v.id))
    },
    async savePtWorkout(id, day, components, status) { await rpc('save_pt_workout', { p_profile: id, p_day: day, p_components: components, p_status: status }) },
    punchUsage: (id) => rpc('punch_usage', { p_profile: id }),
    async endMembership(id) { must(await sb.from('memberships').update({ status: 'cancelled' }).eq('id', id)) },
    async uploadAvatar(profileId, jpeg) {
      const path = `${profileId}/${Date.now()}.jpg`
      const up = await sb.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg', upsert: true })
      if (up.error) throw new Error(up.error.message)
      const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl
      must(await sb.from('profiles').update({ avatar_url: url }).eq('id', profileId))
      return url
    },
    async addClass(c) { must(await sb.from('classes').insert(c)) },
    async renameClass(id, title) { must(await sb.from('classes').update({ title }).eq('id', id)) },
    staffAdd: (c, p, w) => rpc('staff_add', { p_class: c, p_profile: p, p_waitlist: w }),
    createDropin: async (name, email, phone, gender) => {
      const p = { p_name: name, p_email: email ?? null, p_phone: phone ?? null }
      if (!gender) return rpc('create_dropin', p)
      // Eldri gagnagrunnur (án 030) þekkir ekki kyn: gesturinn fer samt inn
      const { data, error } = await sb.rpc('create_dropin', { ...p, p_gender: gender })
      if (error?.code === 'PGRST202') return rpc('create_dropin', p)
      if (error) throw error
      return data
    },
    hasAccess: () => rpc('has_access'),
    leaderboard: (w, k) => rpc('component_leaderboard', { p_workout: w, p_key: k }),
    subscribe(cb) {
      const ch = sb.channel('box800')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'classes' }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'workouts' }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'results' }, cb)
        .subscribe()
      // Fjöldi í tímum annarra sést ekki í rauntíma (persónuvernd), svo uppfært reglulega líka
      const t = setInterval(cb, 30000)
      return () => { clearInterval(t); sb.removeChannel(ch) }
    },
  }
}
