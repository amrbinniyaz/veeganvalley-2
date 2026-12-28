const $ = (selector, root = document) => root.querySelector(selector)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function setupNavigation() {
  const header = $('.site-header')
  const toggle = $('.menu-toggle')
  const menu = $('#mobile-menu')
  const main = $('#main')

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open))
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
    menu.hidden = !open
    header.classList.toggle('menu-open', open)
    document.body.classList.toggle('modal-open', open)
    main.inert = open
    $('footer').inert = open
  }

  toggle.addEventListener('click', () => setOpen(menu.hidden))
  menu.addEventListener('click', event => {
    if (event.target.closest('a')) setOpen(false)
  })
  document.addEventListener('keydown', event => {
    if (menu.hidden) return
    if (event.key === 'Escape') {
      setOpen(false)
      toggle.focus()
    } else if (event.key === 'Tab') {
      const last = $('a:last-of-type', menu)
      const brand = $('.brand', header)
      if (event.shiftKey && document.activeElement === brand) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        brand.focus()
      }
    }
  })
  matchMedia('(min-width: 768px)').addEventListener('change', () => setOpen(false))
}

// The illustrative timer and weight use seven-segment digits, independent of fonts.
const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
const strokes = {
  a: [1, 0, 7, 0], b: [8, 1, 8, 6.5], c: [8, 8.5, 8, 14],
  d: [1, 15, 7, 15], e: [0, 8.5, 0, 14], f: [0, 1, 0, 6.5], g: [1, 7.5, 7, 7.5],
}
function led(value) {
  let path = ''
  let x = 0
  for (const char of value) {
    if (char === ':' || char === '.') {
      path += char === ':' ? `M${x} 4v1M${x} 11v1` : `M${x - 1} 14v1`
      x += 5
    } else {
      for (const key of digits[char]) {
        const [x1, y1, x2, y2] = strokes[key]
        path += `M${x + x1} ${y1}L${x + x2} ${y2}`
      }
      x += 13
    }
  }
  return path
}

// Every part of the brew samples the same 16-second clock. Nothing inside the
// scene has a separate CSS animation, so any frame can be paused or revisited.
const cycleMs = 16000
const stillMs = 8240
const flight = .22
const pours = [
  { start: .84, end: 2.3, radius: 12, period: 1.73 },
  { start: 4.2, end: 8.94, radius: 30, period: 2.02 },
]
const drops = [4.96, 5.38, 11.42, 12.19]
const flowStart = 5.78
const flowEnd = 10.8
const dripInterval = (flowEnd - flowStart) / 11
const progress = (t, start, end) => Math.max(0, Math.min(1, (t - start) / (end - start)))
function ease(t, start, end) {
  const u = progress(t, start, end)
  return u * u * (3 - 2 * u)
}
const turn = Math.PI * 2
const pose = (node, value) => node.setAttribute('transform', value)
const alpha = (node, value) => { node.style.opacity = value }

// The input is measured at the bed. The scale includes all of the water,
// even while it moves from the filter into the carafe.
function brewAt(t) {
  const [bloom, pour] = pours
  const first = progress(t - flight, bloom.start, bloom.end)
  const second = progress(t - flight, pour.start, pour.end)
  const wet = ease(t, bloom.start + flight, 2.58)
  const foam = wet - .27 * ease(t, 2.6, 3.96) - .58 * ease(t, 9.2, 12.5)
  const pool = ease(t, pour.start + flight, pour.end) - ease(t, pour.end + flight, 12.1)
  const reset = ease(t, 14.8, 15.93)
  const bed = 268 - (16 * foam + 18 * pool) * (1 - reset)
  const collected = .024 * ease(t, drops[0], 5.47) + .95 * ease(t, 5.23, 11.88) +
    .018 * ease(t, drops[2], 11.71) + .008 * ease(t, drops[3], 12.45)
  // The glass widens towards the foot, so the height rises faster near the neck.
  const coffeeY = 514 - 82 * (collected * .78 + collected ** 2 * .22)
  const grams = 42 * first + 208 * second
  const seconds = 168 * progress(t, bloom.start + flight, drops.at(-1))
  return { t, wet, pool, reset, bed, collected, coffeeY, grams, seconds }
}

function drawScale() {
  const scale = $('#scale-display')
  const timer = $('#timer')
  const weight = $('#weight')
  let reading
  return ({ t, grams, seconds }) => {
    const clear = t > 15.36
    const sec = clear ? 0 : Math.round(seconds)
    const mass = (clear ? 0 : grams).toFixed(1)
    const mmss = [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':')
    alpha(scale, 1 - ease(t, 15, 15.34) + ease(t, 15.4, 15.9))
    if (reading === mmss + mass) return
    reading = mmss + mass
    timer.setAttribute('d', led(mmss))
    weight.setAttribute('d', led(mass))
    pose(weight, 'translate(' + (235 + (5 - mass.length) * 13) + ' 585)')
  }
}

function drawFilter() {
  const edge = $('#bed-edge')
  const stain = $('#stain')
  const eddies = $('#eddies')
  const dry = $('#dry-bed')
  const water = $('#cone-water')
  const bubbles = [...document.querySelectorAll('#foam-crowns use')]
  // Offset each bubble in the plane of the bed, with individual sizes and lifetimes.
  const sites = [
    [-26, -2, 1.15], [30, -4, 1.45], [-12, -8, .84], [8, 3, 1.1],
    [43, 6, .8], [-39, 5, 1.32], [12, -8, 1.34], [-18, 7, .72],
  ]
  return ({ t, wet, pool, bed, reset }) => {
    const swell = (268 - bed) / 16
    edge.setAttribute('cy', Math.max(254, bed + 1))
    edge.setAttribute('rx', 59 + 11 * Math.min(swell, 1))
    edge.setAttribute('ry', 14 + 9 * Math.min(swell, 1))
    const saturation = (wet + pool - .42 * ease(t, 10, 12.1)) * (1 - reset)
    alpha(stain, saturation * .31)
    stain.setAttribute('cy', 279 - 18 * saturation)
    stain.setAttribute('rx', 69 + 15 * saturation)
    alpha(dry, .78 - .74 * wet * (1 - reset) + .29 * ease(t, 10, 12.6) * (1 - reset))
    // The liquid spreads across the widening cone, behind the folded front edge.
    pose(water, `translate(238 ${bed}) scale(${.81 + .379 * pool} ${.8 + .58 * pool})`)
    pose(eddies, 'rotate(' + (t * 117) + ')')
    alpha(water, ease(pool, 0, .19))
    bubbles.forEach((bubble, i) => {
      const [x, y, r] = sites[i]
      const age = (t - 1.24 - .148 * i) / (1.15 + .23 * (i % 4))
      const life = age < 1 ? age : (age - 1) % 1
      const size = ease(life, 0, .68) * (1 - ease(life, .77, .89))
      const active = ease(t, 1.1, 1.8) - ease(t, 10.1, 11.65)
      const radius = size * active * r * (1 - .42 * ease(t, 3.32, 4.8))
      pose(bubble, `translate(${238 + x * (1 + .24 * pool)} ${bed + y - size * 2}) scale(${radius})`)
    })
  }
}

// Project a circular pour into the perspective of the paper cone. The spout
// pivots at its opening. Gravity bends the stream away from the tangent there.
function drawKettle() {
  const kettle = $('#kettle')
  const line = $('#pour')
  const water = $('#water')
  const impact = $('#bloom')
  const ring = $('.water-ring')
  const flecks = $('.bubbles')
  const glints = document.querySelectorAll('.flow')
  return ({ t, bed }) => {
    const pour = t < 3.55 ? pours[0] : pours[1]
    const { start, end } = pour
    const tip = ease(t, .13, .98) - .72 * ease(t, 2.32, 3.26) +
      .72 * ease(t, 3.58, 4.38) - ease(t, 8.98, 10.13)
    const swing = ease(t, start, start + .5) - ease(t, end - .56, end)
    const angle = (t - start) * turn / pour.period
    const radius = pour.radius * swing
    const x = 317 - 24 * tip + radius * Math.sin(angle)
    const y = 119 + 39 * tip + radius * .28 * Math.cos(angle)
    const tilt = -1.5 - 20.5 * tip + 1.8 * swing * Math.cos(angle)
    pose(kettle, `translate(${x} ${y}) rotate(${tilt})`)

    const hitX = 238 + radius * Math.sin(angle - .18)
    const hitY = bed + radius * .29 * Math.cos(angle - .18)
    const contact = ease(t, start + flight - .03, start + flight + .04) - ease(t, end + flight, end + .53)
    const ripple = (Math.max(0, t - start - flight) * 2.1) % 1
    pose(impact, `translate(${hitX} ${hitY})`)
    alpha(impact, contact)
    pose(ring, 'scale(' + (.32 + .8 * ripple) + ')')
    alpha(ring, Math.sin(ripple * Math.PI))
    pose(flecks, 'scale(' + (1 + .22 * Math.sin(32 * t)) + ')')

    // Use the two ends of a short travelling segment rather than fading the
    // whole stream on or off. The last thread falls clear as the kettle lifts.
    const head = progress(t, start, start + flight)
    const tail = progress(t, end, end + flight)
    if (tail >= head) {
      line.setAttribute('d', '')
      water.setAttribute('d', '')
      return
    }
    const dx = hitX - x
    const dy = hitY - y
    const fall = dy * .65
    const point = u => [x + dx * u, y + (dy - fall + fall * u) * u]
    const [ax, ay] = point(tail)
    const [bx, by] = point(head)
    // Exact quadratic control point for the portion of the falling arc in flight.
    const mx = (ax + bx) / 2
    const my = (ay + by - fall * (head - tail) ** 2) / 2
    const taper = 1 - .7 * tail
    const a = 3 * taper
    const b = 2 * taper
    line.setAttribute('d', `M${ax} ${ay}Q${mx} ${my} ${bx} ${by}`)
    water.setAttribute('d', `M${ax-a} ${ay-a}Q${mx-b} ${my} ${bx-b} ${by}
      q${b} ${b} ${2*b} 0 Q${mx+b} ${my} ${ax+a} ${ay+a} q${b} ${-2.6*a} ${-2*a} ${-2*a}Z`)
    glints.forEach(node => node.setAttribute('stroke-dashoffset', -390 * t))
  }
}

// A pair of drops, a narrow ribbon, then two beads at the end of extraction.
// The stream and the rings both use the live surface height in the server.
function drawServer() {
  const coffee = $('#extracted')
  const sides = $('#coffee-body')
  const surface = $('#meniscus')
  const ribbon = $('#ribbon')
  const bead = $('#last-drop')
  const wave = $('#server-ripple')
  return ({ t, collected, coffeeY, reset }) => {
    const x = 235
    const start = 398
    const depth = coffeeY - start
    const spread = ease(collected, 0, .048)
    const radius = Math.min(96, 67 + (coffeeY - 390) * .334)
    const width = radius * (.1 + .9 * Math.sqrt(spread))
    pose(surface, `translate(${x} ${coffeeY}) scale(${width / 90})`)
    alpha(coffee, ease(t, drops[0], drops[0] + .08) * (1 - reset))
    // The initial puddle spreads across the floor before it meets the sides.
    const bottom = 514 + 8 * spread
    const foot = width + .345 * (bottom - coffeeY)
    sides.setAttribute('d', `M${x-width} ${coffeeY}a${width} ${width * .22} 0 0 1 ${width*2} 0
      L${x+foot} ${bottom}a${foot} ${foot * .245} 0 0 1 ${-2*foot} 0Z`)

    const front = progress(t, flowStart - .3, flowStart) ** 2
    const back = progress(t, flowEnd - .32, flowEnd) ** 2
    const strength = .48 + .62 * (ease(t, 5.46, 6.36) - ease(t, 9.48, flowEnd))
    pose(ribbon, `translate(${x} ${start + depth * back}) scale(${strength} ${depth * (front - back)})`)
    const flowing = t >= flowStart && t < flowEnd
    const sincePulse = (t - flowStart) % dripInterval
    const landing = flowing ? t - sincePulse + dripInterval : drops.find(time => t <= time)
    const size = flowing ? .75 : landing && ease(t, landing - .44, landing - .21)
    if (size > 0) {
      const fall = progress(t, landing - .26, landing)
      const y = start + 10 * size + (depth - 10 * size) * fall ** 2
      pose(bead, `translate(${x} ${y}) scale(${size})`)
    } else {
      pose(bead, 'scale(0)')
    }
    const lastDrop = drops.findLast(time => time <= t) ?? drops[0]
    const lastHit = flowing ? t - sincePulse : Math.max(lastDrop, t >= flowEnd ? flowEnd : 0)
    const cycle = progress(t, lastHit, lastHit + (t >= flowEnd ? .67 : dripInterval))
    const ringSize = (.2 + 1.25 * cycle) * Math.min(1, width / 34)
    pose(wave, `translate(${x} ${coffeeY}) scale(${ringSize})`)
    alpha(wave, Math.sin(cycle * Math.PI) * .91)
  }
}

function drawDetails() {
  const vapour = document.querySelectorAll('.scene .steam')
  const note = $('#brew-note')
  const text = $('#brew-caption')
  const line = $('#note-line')
  const heart = $('#brew-heart')
  const captions = [
    [0, 'Let it bloom'],
    [3.8, 'Pour in circles'],
    [9.27, 'Drop by drop'],
    [12.53, 'Take a sip!'],
  ]
  return ({ t, bed, wet, reset }) => {
    const serve = ease(t, 10.3, 12.65)
    const hot = wet * (.52 + .48 * serve) * (1 - reset)
    vapour.forEach((path, i) => {
      const age = (t / 2.55 + (i % 3) / 3) % 1
      const lift = bed - 239 - 24 * age
      const drift = (7 + serve * 3) * Math.sin(turn * age + i)
      const size = 1 + .36 * serve
      pose(path, `translate(${drift} ${lift + 235}) scale(1 ${size}) translate(0 -235)`)
      alpha(path, Math.sin(age * Math.PI) ** .7 * hot)
    })
    const index = captions.findLastIndex(([at]) => t >= at)
    const [start, label] = captions[index]
    const end = captions[index + 1]?.[0] ?? 15.54
    const visible = ease(t, start, start + .34) - ease(t, end - .29, end)
    if (text.textContent !== label) text.textContent = label
    alpha(note, visible)
    pose(note, `translate(158 ${68 + 9 * (1 - visible)}) rotate(-7)`)
    line.setAttribute('stroke-dashoffset', 1 - ease(t, start + .16, start + .73))
    alpha(heart, index === 3 ? 1 : 0)
    heart.setAttribute('stroke-dashoffset', 1 - ease(t, 12.99, 13.54))
  }
}

function setupPour() {
  const scene = $('.scene')
  const toggle = $('.motion-toggle')
  const layers = [drawFilter(), drawServer(), drawKettle(), drawScale(), drawDetails()]
  let paused = false
  let onscreen = false
  let elapsed = 0
  let previous
  let frame

  function render(ms) {
    // All fades finish before the seam. Hold the exact opening frame there.
    const brew = brewAt(ms >= 15940 ? 0 : ms / 1000)
    for (const draw of layers) draw(brew)
  }
  function advance(now) {
    const delta = previous === undefined ? 0 : Math.max(0, Math.min(100, now - previous))
    previous = now
    elapsed = (elapsed + delta) % cycleMs
    render(elapsed)
    frame = requestAnimationFrame(advance)
  }
  function sync() {
    cancelAnimationFrame(frame)
    previous = undefined
    toggle.hidden = reducedMotion.matches
    toggle.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation')
    document.body.classList.toggle('still', paused || reducedMotion.matches)
    if (reducedMotion.matches) {
      render(stillMs)
    } else if (onscreen && !paused && !document.hidden) {
      frame = requestAnimationFrame(advance)
    }
  }
  toggle.addEventListener('click', () => {
    paused = !paused
    sync()
  })
  reducedMotion.addEventListener('change', () => {
    paused = false
    elapsed = stillMs
    sync()
  })
  document.addEventListener('visibilitychange', sync)
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting
    sync()
  }).observe(scene)
  render(0)
  sync()
}

function setupArt() {
  const dialog = $('#artwork')
  const photo = $('img', dialog)
  const card = $('.postcard')
  const flip = $('.turn-card', card)
  flip.hidden = false
  flip.addEventListener('click', () => {
    const turned = card.classList.toggle('turned')
    flip.setAttribute('aria-expanded', String(turned))
    $('span', flip).textContent = turned ? 'Flip back' : 'Flip card'
    $('.paper-front', card).inert = turned
    $('.paper-back', card).inert = !turned
    if (!reducedMotion.matches) {
      flip.animate([{ opacity: 0 }, { opacity: 0, offset: .62 }, { opacity: 1 }], 840)
    }
  })

  for (const link of document.querySelectorAll('[data-enlarge]')) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      // Tracked here because Umami's link attribute would leave the page.
      window.umami?.track(link.closest('.poster') ? 'Event view poster' : 'Event view café art')
      photo.src = link.href
      photo.alt = link.closest('.poster') ? 'Original Omakase 2027 event poster' : $('img', link).alt
      dialog.showModal()
    })
  }
  $('button', dialog).addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })

  const prints = new IntersectionObserver(entries => {
    for (const entry of entries) {
      entry.target.classList.toggle('offstage', !entry.isIntersecting)
      if (entry.isIntersecting) entry.target.classList.add('arrived')
    }
  }, { threshold: .12 })
  document.querySelectorAll('[data-print]').forEach(figure => prints.observe(figure))
}

const capacity = 10
const basePrice = 1800
const gstPercent = 5
const closes = Date.parse('2027-01-10T12:00:00+05:30')
const money = amount => '₹' + amount.toLocaleString('en-IN')
const groupSize = count => count + (count === 1 ? ' seat' : ' seats')

function quote(count) {
  const subtotal = basePrice * count
  const tax = subtotal * gstPercent / 100
  return { subtotal, tax, total: subtotal + tax }
}

const seatNotes = ['just me', 'you & a friend', 'a little gang', 'a little gang', 'a little gang',
  'the whole crew', 'the whole crew', 'the whole crew', 'the whole crew', 'the full bar!']

function setupCounter(form) {
  const range = form.elements.seats
  const fewer = $('#decrease')
  const more = $('#increase')

  function render() {
    const count = Number(range.value)
    const { subtotal, tax, total } = quote(count)
    fewer.disabled = count <= 1
    more.disabled = count >= capacity
    range.style.setProperty('--fill', (count - 1) / (capacity - 1))
    range.setAttribute('aria-valuetext', groupSize(count))
    $('#count').textContent = count
    $('#seat-note').textContent = seatNotes[count - 1]
    $('#subtotal-label').textContent = groupSize(count) + ' × ' + money(basePrice)
    $('#subtotal').textContent = money(subtotal)
    $('#tax').textContent = money(tax)
    $('#total').textContent = money(total)
  }

  function step(by) {
    range.value = Number(range.value) + by
    render()
    // Keep keyboard focus on a usable control at either end.
    if (by > 0 && more.disabled) fewer.focus({ preventScroll: true })
    if (by < 0 && fewer.disabled) more.focus({ preventScroll: true })
  }

  fewer.addEventListener('click', () => step(-1))
  more.addEventListener('click', () => step(1))
  range.addEventListener('input', render)
  window.addEventListener('pageshow', render)
  render()
}

function requestURL(form) {
  const fields = new FormData(form)
  const count = Number(fields.get('seats'))
  const { subtotal, tax, total } = quote(count)
  const batch = fields.get('batch')
  const time = $('input[name=batch]:checked + .batch strong', form).textContent
  const note = fields.get('allergies').trim()
  const lines = [
    'Hi Vegan Valley! I’d like to request ' + groupSize(count) + ' for Omakase 2027.',
    'Sunday, 10 January 2027 · Vegan Valley, South Beach, Kozhikode',
    'Batch ' + batch + ' · ' + time + ' IST',
    'Name: ' + fields.get('guest').trim(),
    groupSize(count) + ' × ' + money(basePrice) + ' = ' + money(subtotal),
    'GST (' + gstPercent + '%): ' + money(tax),
    'Total: ' + money(total),
  ]
  if (note) lines.push('Allergy note: ' + note)
  lines.push('Could you confirm the batch time, total and availability?')
  return 'https://wa.me/917736005800?text=' + encodeURIComponent(lines.join('\n'))
}

// Count calendar days in Kozhikode, wherever the visitor is.
function showCountdown() {
  const day = ms => Math.floor((ms + 19800000) / 86400000)
  const left = day(closes) - day(Date.now())
  const line = $('.countdown')
  $('strong', line).textContent = left > 1 ? left : left === 1 ? 'Tomorrow' : 'Today'
  $('span', line).textContent = left > 1 ? 'days to go' : 'see you at the bar!'
  line.hidden = false
}

function setupBooking() {
  const form = $('#request')
  const name = $('#guest')
  let timer

  function finish() {
    clearTimeout(timer)
    const wasEditing = form.contains(document.activeElement)
    form.hidden = true
    $('.countdown').hidden = true
    $('.finished').hidden = false
    $('#booking-title').innerHTML = 'THANK <em>you.</em>'
    document.querySelectorAll('[data-book-label]').forEach(label => {
      label.textContent = 'Event ended'
    })
    if (wasEditing) $('#booking').focus()
  }

  // Also expire an open tab, including one restored from the back/forward cache.
  function checkTime() {
    clearTimeout(timer)
    const remaining = closes - Date.now()
    if (remaining <= 0) return finish()
    showCountdown()
    timer = setTimeout(checkTime, Math.min(remaining, 600000))
  }

  if (Date.now() >= closes) return finish()
  setupCounter(form)
  name.addEventListener('input', () => window.umami?.track('Event booking started'), { once: true })
  name.addEventListener('input', () => {
    name.setCustomValidity(name.value && !name.value.trim() ? 'Please enter your name.' : '')
  })
  form.addEventListener('submit', event => {
    event.preventDefault()
    if (Date.now() >= closes) return finish()
    const seats = Number(form.elements.seats.value)
    window.umami?.track('Event booking sent', { event: 'Omakase 2027', batch: form.elements.batch.value, seats, value: quote(seats).total })
    window.open(requestURL(form), '_blank', 'noopener,noreferrer')
  })
  form.hidden = false
  window.addEventListener('pageshow', checkTime)
  document.addEventListener('visibilitychange', checkTime)
  checkTime()
}

$('[data-year]').textContent = new Date().getFullYear()
setupNavigation()
setupBooking()
setupPour()
setupArt()
