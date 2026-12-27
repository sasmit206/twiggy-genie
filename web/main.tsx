import React, { useState, useEffect, useRef, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Soup,
  Send,
  ShoppingBag,
  MapPin,
  ArrowUpRight,
  Plus,
  Minus,
  LogOut,
  Trash2,
  Check,
  SlidersHorizontal,
  X,
  Search,
  Flame,
  Clock3,
  ChevronRight,
  Store,
  Sparkles,
  Leaf,
  Languages,
  Star,
  Utensils,
  Salad,
  CakeSlice,
  CookingPot,
  RotateCcw,
} from 'lucide-react'
import {
  cities,
  allergens,
  pins,
  type Fact,
  type Profile,
  type Cart,
  type Order,
  type Result,
} from '../src/schema'
import type { Reply, Trace } from '../src/agent'
import { Thali } from './Thali'
import './style.css'
const money = (n: number) => '₹' + n.toLocaleString('en-IN')
let csrf = ''
async function api<T = unknown>(
  path: string,
  data?: unknown,
  method = data ? 'POST' : 'GET',
): Promise<T> {
  const r = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: JSON.stringify(data),
  })
  if (r.status === 401 && csrf) location.reload()
  const body = await r.json()
  if (!r.ok) throw Error(body.message || 'Try again shortly.')
  return body
}
const defaults: Profile = {
  city: 'Bengaluru',
  diet: 'veg',
  allergens: [],
  budget: 1000,
  memory: false,
  lat: 12.9716,
  lng: 77.5946,
}
type Me = { profile: Profile; csrf: string; model: boolean }
function Brand() {
  return (
    <strong className="brand">
      <i>
        <Soup size={24} />
      </i>
      Twiggy <em>Genie</em>
    </strong>
  )
}
function Account({ me, close }: { me?: Me; close?: () => void }) {
  const [signup, setSignup] = useState(true),
    [p, set] = useState(me?.profile || defaults),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    wait(true)
    try {
      const fields = Object.fromEntries(new FormData(e.currentTarget))
      if (me) await api('profile', p, 'PUT')
      else await api(signup ? 'signup' : 'login', { ...fields, profile: p })
      location.reload()
    } catch (e) {
      warn((e as Error).message)
      wait(false)
    }
  }
  return (
    <div className={me ? 'shade' : 'signin'}>
      {!me && (
        <section className="welcome">
          <Brand />
          <div>
            <div className="eyebrow">YOUR FOOD ASSISTANT</div>
            <h1>
              Tell me what
              <br />
              you’re <em>craving.</em>
            </h1>
            <p>
              Ask in English or Hinglish. I’ll check the menus, your preferences and your budget.
            </p>
          </div>
          <Thali />
          <div className="sample">
            <Sparkles size={18} />
            “Kuch teekha under ₹300?”
          </div>
        </section>
      )}
      <form className="card account" onSubmit={submit}>
        {me ? (
          <div className="row">
            <h2>Delivery profile</h2>
            <button type="button" className="icon" aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
        ) : (
          <>
            <Brand />
            <h1>{signup ? 'Let’s get started' : 'Welcome back'}</h1>
            <div className="tabs">
              {['Create account', 'Log in'].map((x, i) => (
                <button
                  key={x}
                  type="button"
                  className={signup === !i ? 'selected' : ''}
                  onClick={() => setSignup(!i)}
                >
                  {x}
                </button>
              ))}
            </div>
            <label>
              Email
              <input required type="email" name="email" autoComplete="email" />
            </label>
            <label>
              Password
              <input
                required
                name="password"
                type="password"
                autoComplete={signup ? 'new-password' : 'current-password'}
                minLength={8}
                placeholder="8 characters or more"
              />
            </label>
          </>
        )}
        {(me || signup) && (
          <>
            <div className="fields">
              <label>
                Delivery city
                <select
                  value={p.city}
                  onChange={(e) => {
                    const city = e.target.value as Profile['city']
                    set({ ...p, city, lat: pins[city][0], lng: pins[city][1] })
                  }}
                >
                  {cities.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Diet
                <select
                  value={p.diet}
                  onChange={(e) => set({ ...p, diet: e.target.value as Profile['diet'] })}
                >
                  {['veg', 'eggetarian', 'jain', 'nonveg'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div>
            {me && (
              <div className="fields">
                {(['lat', 'lng'] as const).map((k) => (
                  <label key={k}>
                    {k === 'lat' ? 'Latitude' : 'Longitude'}
                    <input
                      type="number"
                      step="any"
                      required
                      value={p[k]}
                      onChange={(e) => set({ ...p, [k]: +e.target.value })}
                    />
                  </label>
                ))}
              </div>
            )}
            <label>
              Order budget (₹)
              <input
                type="number"
                required
                min={1}
                value={p.budget || ''}
                onChange={(e) => set({ ...p, budget: +e.target.value })}
              />
            </label>
            <label>Allergens to exclude</label>
            <div className="chips">
              {allergens.map((a) => (
                <button
                  type="button"
                  key={a}
                  aria-pressed={p.allergens.includes(a)}
                  onClick={() =>
                    set({
                      ...p,
                      allergens: p.allergens.includes(a)
                        ? p.allergens.filter((x) => x !== a)
                        : [...p.allergens, a],
                    })
                  }
                >
                  {a.replace('_', ' ')}
                </button>
              ))}
            </div>
            <small>Based on menu labels. Cross-contact cannot be ruled out.</small>
            {me && (
              <label>
                <input
                  type="checkbox"
                  checked={p.memory}
                  onChange={(e) => set({ ...p, memory: e.target.checked })}
                />{' '}
                Suggest my usual from delivered orders
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {me ? 'Save profile' : signup ? 'Create account' : 'Log in'} <ArrowUpRight size={19} />
        </button>
        {!me && <small className="center">Practice orders only · No payment or delivery</small>}
      </form>
    </div>
  )
}
function App() {
  const [me, setMe] = useState<Me | null>(),
    [profile, edit] = useState(false),
    [open, drawer] = useState(false),
    [cart, setCart] = useState<Cart>(),
    [shops, list] = useState<Result<'get_menu'>[]>([]),
    [orders, track] = useState<Order[]>([])
  const [query, search] = useState(''),
    [text, type] = useState(''),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [online, live] = useState(false),
    [now, time] = useState(Date.now()),
    [history, log] = useState<{ user: string; reply: Reply; trace: Trace[] }[]>([]),
    [events, show] = useState<Trace[]>([]),
    [active, pending] = useState<Reply>(),
    [catalog, toggle] = useState(true)
  const end = useRef<HTMLDivElement>(null),
    abort = useRef<AbortController | null>(null)
  const sync = async () => {
    const c = await api<Cart>('view_cart', {})
    setCart(c)
    return c
  }
  const browse = async (q = '', visible = true) => {
    const s = await api<Result<'search_restaurants'>>('search_restaurants', {
      limit: 25,
      ...(q ? { query: q } : {}),
    })
    list(s.restaurants)
    toggle(visible)
  }
  useEffect(() => {
    api<Me>('me')
      .then((m) => {
        csrf = m.csrf
        setMe(m)
      })
      .catch(() => setMe(null))
  }, [])
  useEffect(() => {
    if (!me) return
    void browse().catch((e) => warn(e.message))
    let observedVersion: number | undefined
    const source = new EventSource('/api/events')
    source.onopen = () => live(true)
    source.onerror = () => live(false)
    source.onmessage = (e) => {
      const { orders, version, revision, active } = JSON.parse(e.data)
      track(orders)
      if (observedVersion !== version) {
        observedVersion = version
        void sync().catch((e) => warn(e.message))
      }
      pending((a) =>
        a?.quote &&
        Date.parse(a.quote.expires_at) > Date.now() &&
        (!active || revision !== a.revision)
          ? undefined
          : a,
      )
    }
    const timer = setInterval(() => time(Date.now()), 1000)
    return () => {
      source.close()
      clearInterval(timer)
    }
  }, [me])
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [history, busy])
  async function perform(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    warn('')
    try {
      await fn()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      abort.current = null
      await sync().catch(() => warn('Cart disconnected. Reload to retry.'))
      wait(false)
    }
  }
  const change = (dish_id: string, operation = 'add', quantity = 1) =>
    perform(async () => {
      const c = await api<Cart>('add_to_cart', {
        dish_id,
        operation,
        quantity,
        version: cart?.version,
      })
      setCart(c)
      pending(undefined)
      if (!c.lines.length) await browse(query)
    })
  const send = (value: string, preview = false) =>
    perform(async () => {
      if (!value.trim()) return
      type('')
      show([])
      toggle(false)
      drawer(false)
      pending(undefined)
      const controller = (abort.current = new AbortController())
      const r = await fetch('/api/chat', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({
          text: value,
          ticket: active?.ticket,
          preview,
          event: crypto.randomUUID(),
        }),
      })
      if (!r.ok) throw Error((await r.json()).message || 'Try again later.')
      let buffer = '',
        reply: Reply | undefined
      const trace: Trace[] = []
      const stream = r.body!.pipeThrough(new TextDecoderStream()).getReader()
      while (true) {
        const { value: chunk, done } = await stream.read()
        if (done) break
        buffer += chunk
        const lines = buffer.split('\n')
        buffer = lines.pop()!
        for (const line of lines) {
          const event = JSON.parse(line)
          if (event.trace) {
            trace.push(event.trace)
            show([...trace])
          } else reply = event.reply
        }
      }
      if (!reply) throw Error('Stream interrupted. Review your cart.')
      log((h) => [...h, { user: value, reply: reply!, trace }])
      pending(reply.ticket ? reply : undefined)
      if (!reply.order && !reply.ticket) await browse(query, false)
      if (reply.order) {
        track((os) => [reply!.order!, ...os.filter((o) => o.order_id !== reply!.order!.order_id)])
        await browse()
      }
    })
  if (me === undefined) return <main>Connecting…</main>
  if (!me) return <Account />
  const p = me.profile,
    remaining = (cart?.limits.max_total ?? p.budget) - (cart?.total ?? 0),
    q = active?.quote,
    expired = q && Date.parse(q.expires_at) <= now
  const option = (d: Fact) => (
    <div className="dish" key={d.dish_id}>
      <span className={'foodIcon ' + d.veg_type} aria-hidden="true">
        {/brownie|chikki|jamun|custard|rasmalai/i.test(d.name) ? (
          <CakeSlice />
        ) : /salad|sprouts/i.test(d.name) ? (
          <Salad />
        ) : /rice|biryani|curry|masala/i.test(d.name) ? (
          <CookingPot />
        ) : (
          <Utensils />
        )}
      </span>
      <div className="dishInfo">
        <b>{d.name}</b>
        <small>
          <strong>{money(d.price)}</strong> <Flame /> {d.spice_level}/5 <Clock3 /> {d.eta_minutes}{' '}
          min · {d.veg_type}
          {d.jain_friendly && d.veg_type === 'veg' ? ' · Jain' : ''}
        </small>
      </div>
      <button
        className="add"
        disabled={busy}
        aria-label={'Add ' + d.name}
        onClick={() => change(d.dish_id)}
      >
        <Plus size={17} />
      </button>
    </div>
  )
  const prompts = [
    { title: 'Spicy < ₹300', icon: <Flame />, message: 'Show me spicy veg food under ₹300' },
    { title: 'In 30 min', icon: <Clock3 />, message: 'What can I get in 30 minutes?' },
    {
      title: 'Hinglish',
      icon: <Languages />,
      message: 'Bhai kuch teekha veg ₹300 ke andar, peanut bilkul nahi',
    },
    ...(p.memory ? [{ title: 'My usual', icon: <Star />, message: 'My usual' }] : []),
  ]
  const traces = (ts: Trace[]) => (
    <details>
      <summary>
        {ts.length} tool {ts.length === 1 ? 'call' : 'calls'} · {ts.reduce((a, t) => a + t.ms, 0)}{' '}
        ms
      </summary>
      {ts.map((t, i) => (
        <small key={i} className={t.error ? 'bad' : ''}>
          {t.tool} {JSON.stringify(t.input)} · {t.summary} · {t.ms} ms
        </small>
      ))}
    </details>
  )
  return (
    <>
      <header>
        <nav>
          <Brand />
          <div className="actions">
            <button className="pill" onClick={() => edit(true)}>
              <MapPin size={16} />
              {p.city} · {p.diet}
              <SlidersHorizontal size={16} />
            </button>
            <button
              className="icon"
              title="Log out"
              onClick={async () => {
                await api('logout', {})
                location.reload()
              }}
            >
              <LogOut size={19} />
            </button>
          </div>
        </nav>
      </header>
      <main className="workspace">
        <section className="chat card">
          <div className="row top">
            <b>
              <span className={online ? 'liveDot' : 'liveDot offline'} />
              {online ? 'Genie' : 'Reconnecting…'}
            </b>
            <div className="actions">
              <small>Simulation only</small>
              {history.length > 0 && (
                <button
                  className="pill"
                  onClick={() => {
                    toggle(!catalog)
                    setTimeout(() => end.current?.scrollIntoView({ block: 'start' }), 50)
                  }}
                >
                  <Store size={15} />
                  {catalog ? 'Hide menu' : 'Browse menu'}
                </button>
              )}
            </div>
          </div>
          <div className="scroll">
            {!history.length && (
              <>
                <div className="intro">
                  <div className="eyebrow">
                    <Sparkles size={15} /> ASK GENIE
                  </div>
                  <h1>What are you craving?</h1>
                  <p>Tell me a dish, a budget or how soon you need it.</p>
                  <Thali />
                </div>
                <div className="chips prompts">
                  {prompts.map(({ message, title, icon }) => (
                    <button
                      disabled={busy}
                      key={message}
                      onClick={() => send(message)}
                      title={message}
                    >
                      {icon}
                      {title}
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {!me.model && (
              <p className="notice">
                Chat recommendations need GROQ_API_KEY on the server. Menu, cart and confirmation
                controls work here.
              </p>
            )}
            {history.map((turn, i) => (
              <article key={i}>
                <div className="user">{turn.user}</div>
                <p>{turn.reply.text}</p>
                {turn.reply.options?.map(option)}
                {turn.trace.length > 0 && traces(turn.trace)}
              </article>
            ))}
            {busy && abort.current && (
              <article>
                <span className="thinking">Checking your request…</span>{' '}
                {events.length > 0 && traces(events)}
                <button className="pill" onClick={() => abort.current?.abort()}>
                  Stop chat
                </button>
              </article>
            )}
            {active && (
              <div className="quote">
                {q && (
                  <>
                    <h3>{q.second_confirmation ? 'Second approval' : 'Review your order'}</h3>
                    <small>
                      {q.restaurant?.name} · {q.address}
                    </small>
                    {q.lines.map((l) => (
                      <p className="row" key={l.dish_id}>
                        {l.quantity} × {l.name}
                        <b>{money(l.subtotal)}</b>
                      </p>
                    ))}
                    <b>
                      {money(q.total)} · {q.eta_minutes} min
                    </b>
                    <small>
                      {expired
                        ? 'Preview expired. Preview your cart again.'
                        : 'Expires ' + new Date(q.expires_at).toLocaleTimeString()}
                      {q.extra_confirmation_required ? ' · Two approvals needed' : ''}
                    </small>
                  </>
                )}
                <div className="actions">
                  <button
                    className="primary"
                    disabled={busy || expired}
                    onClick={() => send('Yes')}
                  >
                    <Check size={17} />
                    {q ? 'Confirm' : 'Add usual'}
                  </button>
                  <button className="pill" disabled={busy} onClick={() => send('Decline')}>
                    Decline
                  </button>
                </div>
              </div>
            )}
            {orders.map((o) => (
              <div className="order" key={o.order_id}>
                <div className="row">
                  <b>{o.status.replaceAll('_', ' ')}</b>
                  {money(o.total)}
                </div>
                <small>
                  #{o.order_id.slice(0, 8)} · {o.eta_minutes} min estimate ·{' '}
                  {o.lines.map((l) => l.quantity + ' × ' + l.name).join(', ')}
                </small>
                <progress value={o.timeline.length} max="5" />
                {['PLACED', 'ACCEPTED'].includes(o.status) && (
                  <button
                    disabled={busy}
                    className="pill"
                    onClick={() =>
                      perform(async () => {
                        const result = await api<Order>('cancel_order', { order_id: o.order_id })
                        track((a) => a.map((x) => (x.order_id === o.order_id ? result : x)))
                      })
                    }
                  >
                    Cancel order
                  </button>
                )}
              </div>
            ))}
            <div ref={end} />
            {catalog && (
              <>
                <form
                  className="search"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void perform(() => browse(query))
                  }}
                >
                  <Search size={18} />
                  <input
                    placeholder="Find a dish, cuisine or restaurant"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() =>
                        perform(async () => {
                          search('')
                          await browse()
                        })
                      }
                    >
                      <X size={16} />
                    </button>
                  )}
                  <button>Search</button>
                </form>
                <div className="row menuTitle">
                  <h3>{query ? 'Search results' : 'Menus in ' + p.city}</h3>
                  <button
                    className="link"
                    onClick={() =>
                      perform(async () => {
                        search('')
                        await browse()
                      })
                    }
                  >
                    <RotateCcw size={14} /> All menus
                  </button>
                </div>
                {!shops.length && (
                  <p>
                    No matches under these limits. Try another dish or check the delivery profile.
                  </p>
                )}
                {shops.map((r) => (
                  <div className="shop" key={r.restaurant_id}>
                    <div className="row shopName">
                      <strong>{r.name}</strong>
                      <small>
                        <span className="rating">★ {r.restaurant_rating}</span> {r.cuisine}
                      </small>
                    </div>
                    {r.dishes.slice(0, shops.length === 1 ? 25 : 2).map(option)}
                    {r.dishes.length <= 4 && (
                      <button
                        className="link"
                        onClick={() =>
                          perform(async () =>
                            list([
                              await api<Result<'get_menu'>>('get_menu', {
                                restaurant_id: r.restaurant_id,
                              }),
                            ]),
                          )
                        }
                      >
                        Full menu →
                      </button>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
          <form
            className="compose"
            onSubmit={(e) => {
              e.preventDefault()
              void send(text)
            }}
          >
            <button
              type="button"
              className="icon"
              aria-label="Browse menus"
              onClick={() => {
                toggle(!catalog)
                setTimeout(() => end.current?.scrollIntoView(), 50)
              }}
            >
              <Store size={20} />
            </button>
            <input
              maxLength={600}
              value={text}
              placeholder="Message Genie…"
              onChange={(e) => type(e.target.value)}
            />
            <button className="primary" aria-label="Send" disabled={busy || !text.trim()}>
              <Send size={19} />
            </button>
          </form>
        </section>
        {open && <div className="back" onClick={() => drawer(false)} />}
        <aside className={'card ' + (open ? 'opened' : '')}>
          <div className="row">
            <h2>
              <ShoppingBag size={20} /> Your cart
            </h2>
            <button className="mobile icon" onClick={() => drawer(false)}>
              <X />
            </button>
          </div>
          <small className="diet">
            <Leaf size={15} />
            {cart?.restaurant?.name ?? p.city} · {cart?.limits.diet ?? p.diet}{' '}
            {cart?.limits.exclude_allergens?.length
              ? '· No ' + cart.limits.exclude_allergens.join(', ')
              : ''}
          </small>
          {!cart?.lines.length && (
            <div className="empty">
              <div className="emptyArt">
                <Soup size={49} />
                <Sparkles size={24} />
              </div>
              <b>Your bowl is empty</b>
              <small>Add a dish to see your total.</small>
            </div>
          )}
          {cart?.lines.map((l) => (
            <div className="line" key={l.dish_id}>
              <div className="row">
                <b>{l.name}</b>
                {money(l.subtotal)}
              </div>
              <div className="step">
                <button
                  disabled={busy}
                  aria-label="Decrease"
                  onClick={() =>
                    change(
                      l.dish_id,
                      l.quantity === 1 ? 'remove' : 'set',
                      Math.max(1, l.quantity - 1),
                    )
                  }
                >
                  {l.quantity === 1 ? <Trash2 /> : <Minus />}
                </button>
                {l.quantity}
                <button
                  disabled={busy}
                  aria-label="Increase"
                  onClick={() => change(l.dish_id, 'set', l.quantity + 1)}
                >
                  <Plus />
                </button>
              </div>
            </div>
          ))}
          <div className="bill">
            <div className="row">
              <b>Total</b>
              <b>{money(cart?.total ?? 0)}</b>
            </div>
            <progress
              aria-label="Budget used"
              value={cart?.total ?? 0}
              max={cart?.limits.max_total ?? p.budget}
            />
            <small>
              {money(remaining)} left of {money(cart?.limits.max_total ?? p.budget)}{' '}
              {cart?.eta_minutes ? '· ' + cart.eta_minutes + ' min' : ''}
            </small>
          </div>
          {cart?.blocking_issue && <p role="alert">{cart.blocking_issue}</p>}
          <button
            className="primary"
            disabled={busy || !cart?.total || !!cart.blocking_issue}
            onClick={() => send('Preview order', true)}
          >
            Preview order <ArrowUpRight size={18} />
          </button>
          {cart &&
            !cart.lines.length &&
            (history.length > 0 ||
              cart.limits.max_total !== p.budget ||
              cart.limits.min_spice !== undefined ||
              cart.limits.max_eta_minutes !== undefined ||
              cart.limits.diet !== p.diet ||
              cart.limits.exclude_allergens?.length !== p.allergens.length) && (
              <button
                className="link"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await api('reset-request', {})
                    search('')
                    log([])
                    pending(undefined)
                    await browse()
                  })
                }
              >
                Start a new request
              </button>
            )}
          <button className="link" onClick={() => edit(true)}>
            Edit delivery & budget
          </button>
        </aside>
      </main>
      <button className="mobile bar primary" onClick={() => drawer(true)}>
        <ShoppingBag size={18} /> Cart · {money(cart?.total ?? 0)}
      </button>
      {profile && <Account me={me} close={() => edit(false)} />}
      {error && (
        <button className="toast" role="alert" onClick={() => warn('')}>
          {error} <X size={18} />
        </button>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
