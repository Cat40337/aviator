import { frameLoop } from './frame'
import { WAIT, type Round } from '../services/game'

const runwayDots = ['.', '..', '...']

type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  alpha: number
  r: number
  life: number
  color: string
}
export function startRenderer(
  canvas: HTMLCanvasElement,
  multDisplay: HTMLElement,
  progress: HTMLElement,
  countdown: HTMLElement,
  dots: HTMLElement,
  read: () => Round,
) {
  const canvasWrapper = canvas.parentElement!
  const ctx = canvas.getContext('2d')!
  let canvasW = 0,
    canvasH = 0,
    currentMultiplier = 1,
    elapsedFlightSec = 0,
    phase: Round['phase'] = 'waiting'
  const particles: Particle[] = []
  const speedLines = Array.from({ length: 48 }, () => ({
    x: Math.random(),
    y: Math.random(),
    len: Math.random() * 54 + 20,
    speed: Math.random() * 1.45 + 0.85,
    alpha: Math.random() * 0.48 + 0.14,
  }))

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    canvasW = rect.width
    canvasH = rect.height
    canvas.width = Math.max(1, Math.floor(canvasW * dpr))
    canvas.height = Math.max(1, Math.floor(canvasH * dpr))
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  function lerp(start: number, end: number, t: number) {
    return start + (end - start) * Math.max(0, Math.min(1, t))
  }
  function lerpColor(c1: number[], c2: number[], t: number) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t)),
    ]
  }

  function applySmoothMultiplierStyle(mult: number) {
    multDisplay.textContent = mult.toFixed(2) + 'x'
    let rgb, glowAlpha, glowBlur
    if (mult <= 2.0) {
      const t = (mult - 1.0) / 1.0
      rgb = lerpColor([240, 249, 255], [34, 211, 238], t)
      glowAlpha = lerp(0.28, 0.58, t)
      glowBlur = lerp(16, 26, t)
    } else if (mult <= 5.0) {
      const t = (mult - 2.0) / 3.0
      rgb = lerpColor([34, 211, 238], [251, 191, 36], t)
      glowAlpha = lerp(0.58, 0.8, t)
      glowBlur = lerp(26, 36, t)
    } else {
      const t = (mult - 5.0) / 5.0
      rgb = lerpColor([251, 191, 36], [255, 59, 92], t)
      glowAlpha = lerp(0.8, 0.96, t)
      glowBlur = lerp(36, 52, t)
    }

    const rgbStr = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
    const glowStr = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${glowAlpha.toFixed(2)})`

    const shakeProgress = Math.max(0, Math.min(1, (mult - 2.5) / 7.5))
    const scale = 1 + shakeProgress * 0.14
    const maxShakePx = shakeProgress * 4.8
    const offsetX = maxShakePx > 0 ? (Math.random() - 0.5) * 2 * maxShakePx : 0
    const offsetY = maxShakePx > 0 ? (Math.random() - 0.5) * 1.2 * maxShakePx : 0
    const rotDeg = maxShakePx > 0 ? (Math.random() - 0.5) * shakeProgress * 2.4 : 0

    multDisplay.style.color = rgbStr
    multDisplay.style.textShadow = `0 0 ${glowBlur.toFixed(0)}px ${glowStr}`
    multDisplay.style.transform = `translate(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px) rotate(${rotDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`

    canvasWrapper.classList.toggle('danger-vignette', mult >= 5.0)
  }

  function spawnExplosion(x: number, y: number, palette: string[]) {
    for (let i = 0; i < 44; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = Math.random() * 270 + 60
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        r: Math.random() * 5.2 + 2.0,
        alpha: 1,
        life: Math.random() * 0.72 + 0.38,
        color: palette[Math.floor(Math.random() * palette.length)],
      })
    }
  }

  function getFlightOrigin() {
    return { x: 0, y: canvasH }
  }

  function getPlanePosition(t: number, origin = getFlightOrigin()) {
    const maxX = canvasW - 76,
      maxY = 64
    const progress = Math.min(1, 1 - Math.exp(-t * 0.28))
    const x = origin.x + progress * (maxX - origin.x)
    const y = origin.y - Math.pow(progress, 1.35) * (origin.y - maxY)
    return { x, y, progress }
  }

  function renderCanvas(now: number, dt: number) {
    ctx.clearRect(0, 0, canvasW, canvasH)
    renderAviator(now)
    if (phase === 'flying') drawSpeedLines(dt, currentMultiplier)

    particles.forEach((p) => {
      ctx.save()
      ctx.globalAlpha = Math.max(0, p.alpha)
      ctx.shadowColor = p.color
      ctx.shadowBlur = 10
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    })
  }

  function drawSpeedLines(dt: number, mult: number) {
    const intensity = Math.min(1, Math.log10(Math.max(1, mult)) / 1.15)
    const count = Math.floor(8 + intensity * (speedLines.length - 8))
    const speedMult = 1 + intensity * 3.8
    ctx.save()
    ctx.lineCap = 'round'
    for (let i = 0; i < count; i++) {
      const s = speedLines[i]
      s.x -= s.speed * dt * speedMult * 0.65
      s.y += s.speed * dt * speedMult * 0.32
      if (s.x < -0.15 || s.y > 1.15) {
        s.x = 1.05 + Math.random() * 0.25
        s.y = Math.random() * 0.75 - 0.1
      }
      const x1 = s.x * canvasW,
        y1 = s.y * canvasH
      const length = s.len * (0.7 + intensity * 1.4)
      ctx.strokeStyle = `rgba(255, 255, 255, ${s.alpha * (0.22 + intensity * 0.45)})`
      ctx.lineWidth = 1.2 + intensity * 0.8
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x1 + length, y1 - length * 0.48)
      ctx.stroke()
    }
    ctx.restore()
  }

  function renderAviator(now: number) {
    const origin = getFlightOrigin()
    const { x: startX, y: startY } = origin
    ctx.fillStyle = '#0d0e13'
    ctx.fillRect(0, 0, canvasW, canvasH)
    ctx.save()
    ctx.translate(startX, startY)
    const offset = (now * 0.00018) % (Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.018)'
    for (let i = 0; i < 16; i++) {
      const a = offset + (i * Math.PI * 2) / 16
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, Math.max(canvasW, canvasH) * 1.4, a, a + Math.PI / 32)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()

    ctx.strokeStyle = 'rgba(255,255,255,0.045)'
    ctx.lineWidth = 1
    for (let x = startX + 68; x < canvasW; x += 68) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, startY)
      ctx.stroke()
    }
    for (let y = startY - 58; y > 0; y -= 58) {
      ctx.beginPath()
      ctx.moveTo(startX, y)
      ctx.lineTo(canvasW, y)
      ctx.stroke()
    }

    if (phase === 'flying') {
      const pos = getPlanePosition(elapsedFlightSec, origin)
      const curveRgb =
        currentMultiplier >= 10 ? '255,59,92' : currentMultiplier >= 5 ? '251,191,36' : '225,29,72'
      const fillGrad = ctx.createLinearGradient(0, pos.y, 0, startY)
      fillGrad.addColorStop(0, `rgba(${curveRgb}, 0.36)`)
      fillGrad.addColorStop(1, `rgba(${curveRgb}, 0.02)`)
      ctx.fillStyle = fillGrad
      ctx.beginPath()
      ctx.moveTo(startX, startY)
      ctx.quadraticCurveTo(
        startX + (pos.x - startX) * 0.55,
        startY - (startY - pos.y) * 0.12,
        pos.x,
        pos.y,
      )
      ctx.lineTo(pos.x, startY)
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = `rgb(${curveRgb})`
      ctx.lineWidth = 4
      ctx.shadowColor = `rgba(${curveRgb}, 0.85)`
      ctx.shadowBlur = 12
      ctx.beginPath()
      ctx.moveTo(startX, startY)
      ctx.quadraticCurveTo(
        startX + (pos.x - startX) * 0.55,
        startY - (startY - pos.y) * 0.12,
        pos.x,
        pos.y,
      )
      ctx.stroke()
      ctx.shadowBlur = 0

      drawAviatorPlane(pos.x, pos.y, -0.27, now, currentMultiplier)
    }
  }

  function drawAviatorPlane(x: number, y: number, angle: number, time: number, mult: number) {
    // Leave room for the exhaust and lower wing as the plane emerges from the corner.
    const launchScale = Math.min(1, x / 60, (canvasH - y) / 20)
    if (launchScale <= 0) return
    ctx.save()
    const shakeAmt = (mult >= 10 ? 2.8 : mult >= 5 ? 1.2 : 0.25) * launchScale
    ctx.translate(x + (Math.random() - 0.5) * shakeAmt, y + (Math.random() - 0.5) * shakeAmt)
    ctx.scale(launchScale, launchScale)
    ctx.rotate(angle)

    const flameLen = 22 + Math.sin(time * 0.05) * 6 + Math.min(mult * 1.8, 22)
    const flameGrad = ctx.createLinearGradient(-28, 0, -28 - flameLen, 0)
    flameGrad.addColorStop(0, mult >= 10 ? '#fff' : '#fff7ed')
    flameGrad.addColorStop(0.35, mult >= 10 ? '#ff3b5c' : '#fb923c')
    flameGrad.addColorStop(1, 'rgba(255,59,92,0)')
    ctx.fillStyle = flameGrad
    ctx.beginPath()
    ctx.moveTo(-26, -5)
    ctx.lineTo(-28 - flameLen, 0)
    ctx.lineTo(-26, 5)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = '#b91c1c'
    ctx.beginPath()
    ctx.moveTo(-26, -2)
    ctx.lineTo(-34, -15)
    ctx.lineTo(-22, -15)
    ctx.lineTo(-14, -2)
    ctx.closePath()
    ctx.fill()

    const bodyGrad = ctx.createLinearGradient(0, -11, 0, 11)
    bodyGrad.addColorStop(0, '#ff4d6d')
    bodyGrad.addColorStop(0.5, '#e11d48')
    bodyGrad.addColorStop(1, '#881337')
    ctx.fillStyle = bodyGrad
    ctx.shadowColor = 'rgba(225,29,72,0.55)'
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.moveTo(32, 2)
    ctx.quadraticCurveTo(18, -12, -28, -4)
    ctx.lineTo(-28, 6)
    ctx.quadraticCurveTo(12, 12, 32, 2)
    ctx.closePath()
    ctx.fill()
    ctx.shadowBlur = 0

    const canopyGrad = ctx.createLinearGradient(2, -11, 14, -2)
    canopyGrad.addColorStop(0, '#e0f2fe')
    canopyGrad.addColorStop(0.4, '#38bdf8')
    canopyGrad.addColorStop(1, '#0369a1')
    ctx.fillStyle = canopyGrad
    ctx.beginPath()
    ctx.ellipse(8, -5, 10, 4.5, -0.15, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#be123c'
    ctx.beginPath()
    ctx.moveTo(8, 2)
    ctx.lineTo(-10, 16)
    ctx.lineTo(-18, 14)
    ctx.lineTo(-6, 2)
    ctx.closePath()
    ctx.fill()

    const propSpin = Math.sin(time * 0.085) * 15
    ctx.strokeStyle = 'rgba(255,255,255,0.88)'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(33, -propSpin)
    ctx.lineTo(33, propSpin)
    ctx.stroke()
    ctx.restore()
  }

  const observer = new ResizeObserver(resizeCanvas)
  observer.observe(canvas)
  resizeCanvas()
  const stop = frameLoop(read, (round, now, dt, mult) => {
    if (phase !== round.phase) {
      canvasWrapper.classList.remove('danger-vignette')
      if (round.phase === 'waiting') particles.length = 0
      if (round.phase === 'crashed') {
        const pos = getPlanePosition(Math.log(mult) / 0.145)
        spawnExplosion(pos.x, pos.y, ['#ff2d55', '#fb923c', '#fde68a', '#ffffff'])
      }
    }
    phase = round.phase
    currentMultiplier = mult
    if (phase === 'waiting') {
      const ms = Math.max(0, round.start - now)
      const elapsedSeconds = Math.floor(Math.max(0, WAIT - ms) / 1000)
      const suffix = runwayDots[elapsedSeconds % runwayDots.length]
      if (dots.textContent !== suffix) dots.textContent = suffix
      progress.style.transform = 'scaleX(' + Math.min(1, ms / WAIT) + ')'
      const text = ms > 0 ? (Math.ceil(ms / 100) / 10).toFixed(1) + ' 秒后起飞' : '即将起飞'
      if (countdown.textContent !== text) countdown.textContent = text
    } else if (phase === 'flying') {
      elapsedFlightSec = Math.max(0, (now - round.start) / 1000)
      applySmoothMultiplierStyle(mult)
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += 265 * dt
      p.vx *= 0.97
      p.alpha -= dt / p.life
      if (p.alpha <= 0) particles.splice(i, 1)
    }

    renderCanvas(now, dt)
  })
  return () => {
    stop()
    observer.disconnect()
  }
}
