import { expect, test } from '@playwright/test'
for (const width of [320, 390, 1280]) {
  test('layout and controls at ' + width + 'px', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/?perf=0')
    await expect(page.getByText('10,000.00', { exact: true })).toBeVisible()
    const logo = page.getByRole('img', { name: 'Aviator', exact: true })
    const balance = page.getByRole('button', { name: /^余额/ })
    await expect(logo).toHaveJSProperty('naturalWidth', 172)
    const mark = (await logo.boundingBox())!
    const wallet = (await balance.boundingBox())!
    expect(mark.x).toBeCloseTo(16, 0)
    expect(mark.x + mark.width).toBeLessThan(wallet.x)
    expect(mark.y + mark.height / 2).toBeCloseTo(wallet.y + wallet.height / 2, 0)
    expect(wallet.x + wallet.width).toBeCloseTo(width - 16, 0)
    const history = (await page.locator('.history-inner').boundingBox())!
    if (width <= 720) expect(history.y).toBeGreaterThan(wallet.y + wallet.height)
    else {
      expect(history.x).toBeGreaterThan(mark.x + mark.width)
      expect(history.x + history.width).toBeLessThan(wallet.x)
    }
    const ledger = page.getByRole('dialog', { name: '我的资金变动记录' })
    await expect(page.locator('.bottom-panel')).not.toContainText('我的资金变动记录')
    await expect(page.locator('.bottom-panel button')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /本局全员下注/ })).toBeVisible()
    await balance.click()
    await expect(ledger).toContainText('暂无资金变动记录')
    await expect(ledger.getByRole('button', { name: '重置余额与账单' })).toBeInViewport()
    await expect(ledger.getByRole('navigation')).toBeHidden()
    await ledger.getByRole('button', { name: '关闭资金变动记录' }).click()
    await expect(ledger).toHaveCount(0)
    await expect(balance).toBeFocused()
    await expect(page.locator('#tab-round-bets')).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(1)
    await expect(page.locator('#second-panel')).toBeHidden()
    await page.getByRole('button', { name: '添加下注 2' }).click()
    await expect(page.locator('#second-panel')).toBeVisible()
    await page.getByRole('button', { name: '收起下注 2' }).click()
    await expect(page.locator('#second-panel')).toBeHidden()
    await page.getByText('实时下注', { exact: false }).first().click()
    await expect(page.locator('.tier-card')).toHaveCount(6)
    await page.getByRole('button', { name: '历史倍率' }).click()
    await page.getByRole('button', { name: '100 局', exact: true }).click()
    const log = page.getByRole('button', { name: '对数刻度' })
    await log.click()
    await expect(log).toHaveAttribute('aria-pressed', 'true')
    const slider = page.getByRole('slider')
    await slider.focus()
    await slider.press('Home')
    await expect(slider).toHaveAttribute('aria-valuenow', '1')
    const box = await slider.boundingBox()
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    await slider.press('Escape')
    await expect(slider).toHaveCount(0)
    await expect(page.locator('#local-performance')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}
test('imports the single-file demo records and pages without loading the entire ledger', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('seeded')) return
    localStorage.setItem('seeded', 'yes')
    localStorage.setItem('crash_hall_balance_v2', '1234.50')
    localStorage.setItem(
      'aviator_multipliers_v1',
      JSON.stringify([
        { at: 2345, value: 3.14 },
        { at: 1234, value: 1.1 },
      ]),
    )
    localStorage.setItem(
      'crash_hall_ledger_v2',
      JSON.stringify(
        Array.from({ length: 46 }, (_, i) => ({
          type: '模拟记录',
          time: '12:00',
          delta: 1,
          detail: '记录' + i,
          balanceAfter: 46 - i,
        })),
      ),
    )
  })
  await page.goto('/?perf=0&trend=1')
  await expect(page.locator('#balance-display')).toHaveText('1,234.50')
  await expect(page.locator('#trend-value')).toHaveText('3.14x')
  const balance = page.getByRole('button', { name: /^余额/ })
  const ledger = page.getByRole('dialog', { name: '我的资金变动记录' })
  await page.locator('#balance-display').click()
  const rows = ledger.locator('tbody tr')
  await expect(rows).toHaveCount(20)
  await expect(rows.first()).toContainText('记录0')
  await expect(rows.first()).toContainText('+1.00')
  await expect(rows.first()).toContainText('46.00')
  await expect(ledger).toContainText('46 笔')
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(rows.first()).toContainText('记录20')
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(rows).toHaveCount(6)
  await page.keyboard.press('Escape')
  await expect(ledger).toHaveCount(0)
  await expect(balance).toBeFocused()
  await expect(page.locator('#trend-plot')).toBeVisible()
  await page.setViewportSize({ width: 320, height: 640 })
  await page.reload()
  await balance.press('Enter')
  await expect(ledger).toContainText('46 笔')
  await expect(rows.first()).toContainText('记录0')
  expect(await ledger.locator('.ledger-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  await page.mouse.click(4, 4)
  await expect(ledger).toHaveCount(0)
})
test('reset from the balance dialog requires confirmation and preserves the ledger on cancel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    localStorage.setItem('crash_hall_balance_v2', '9975.00')
    localStorage.setItem(
      'crash_hall_ledger_v2',
      JSON.stringify(
        Array.from({ length: 25 }, (_, i) => ({
          type: '模拟记录',
          time: '12:00',
          delta: -1,
          detail: '记录' + i,
          balanceAfter: 9975 + i,
        })),
      ),
    )
  })
  await page.goto('/?perf=0')
  const balance = page.getByRole('button', { name: /^余额/ })
  const ledger = page.getByRole('dialog', { name: '我的资金变动记录' })
  const reset = ledger.getByRole('button', { name: '重置余额与账单' })
  const confirm = page.getByRole('alertdialog')
  await expect(balance).toContainText('9,975.00')
  await balance.click()
  await expect(ledger.locator('tbody tr')).toHaveCount(20)
  await expect(reset).toBeInViewport()
  await ledger.getByRole('button', { name: '下一页' }).click()
  await expect(ledger).toContainText('记录20')
  await reset.click()
  await expect(confirm.getByRole('button', { name: '取消' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(confirm).toBeHidden()
  await expect(reset).toBeFocused()
  await reset.click()
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(ledger).toContainText('记录20')
  await expect(page.locator('#balance-display')).toHaveText('9,975.00')
  await reset.click()
  await confirm.getByRole('button', { name: '确认重置' }).click()
  await expect(ledger).toHaveCount(0)
  await expect(balance).toHaveText('余额10,000.00')
  await expect(page.getByText('余额已重置为 10,000.00，账单已清空')).toBeVisible()
  await page.reload()
  await expect(balance).toContainText('10,000.00')
  await balance.click()
  await expect(ledger).toContainText('暂无资金变动记录')
})
test('the runway dots cycle once a second without shifting the label', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:00:10Z'))
  await page.goto('/?perf=0')
  const title = page.locator('.waiting-title')
  await expect(title).toHaveText('机场跑道清理中.')
  const initial = await title.boundingBox()
  await page.clock.runFor(50)
  for (const suffix of ['..', '...', '.', '..']) {
    await page.clock.fastForward(1000)
    await expect(title).toHaveText('机场跑道清理中' + suffix)
    expect(await title.boundingBox()).toEqual(initial)
  }
})
test('the runway countdown highlights both full panels even after placement', async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 900 })
  await page.goto('/?perf=0')
  const box = page.locator('.waiting-box')
  await expect(box.locator('img')).toHaveJSProperty('naturalWidth', 172)
  await expect(box.locator('.waiting-title')).toHaveText(/^机场跑道清理中\.{1,3}$/)
  await expect(box.locator('.waiting-sub')).toHaveText(/\d\.\d 秒后起飞/)
  const glows = page.locator('.takeoff-glow')
  await expect(glows).toHaveCount(1)
  await page.getByRole('button', { name: '添加下注 2' }).click()
  await expect(glows).toHaveCount(2)
  for (const id of ['first-panel', 'second-panel']) {
    const panel = page.locator('#' + id)
    expect(await panel.locator(':scope > .takeoff-glow').boundingBox()).toEqual(
      await panel.boundingBox(),
    )
  }
  const starts = await glows.evaluateAll((nodes) =>
    nodes.map((node) => node.getAnimations()[0].startTime),
  )
  expect(starts[0]).not.toBeNull()
  expect(new Set(starts).size).toBe(1)
  const peaks = await glows.first().evaluate((node) =>
    (node.getAnimations()[0].effect as KeyframeEffect)
      .getKeyframes()
      .filter((frame) => Number(frame.opacity) > 0)
      .map((frame) => frame.computedOffset),
  )
  expect(peaks.length).toBeGreaterThan(2)
  for (let i = 2; i < peaks.length; i++) {
    expect(peaks[i] - peaks[i - 1]).toBeLessThan(peaks[i - 1] - peaks[i - 2])
  }
  await page.locator('#action-btn-0').click()
  await page.locator('#action-btn-1').click()
  await expect(page.locator('#action-btn-0')).toContainText('取消')
  await expect(page.locator('#action-btn-1')).toContainText('取消')
  await expect(page.locator('[data-panel] > .takeoff-glow')).toHaveCount(2)
  await expect(page.locator('button .takeoff-glow')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.takeoff-glow:visible')).toHaveCount(0)
  await expect(box.locator('.waiting-sub')).toBeVisible()
})
test('samples visible frames on a mobile viewport and changes game phase', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const panel = page.locator('#local-performance')
  await expect(panel).toContainText(/\d+ FPS/, { timeout: 5000 })
  await expect(page.locator('#mult-display:visible, .crash-label:visible').first()).toBeVisible({
    timeout: 8500,
  })
  await expect(page.locator('.takeoff-glow')).toHaveCount(0)
  await expect(page.locator('.waiting-box')).toBeHidden()
  console.log('sampled ' + (await panel.innerText()).match(/\d+ FPS/)?.[0])
})
test('switching history windows, local monitor and user preferences leaves one renderer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?trend=1')
  await expect(page.locator('#trend-plot')).toBeVisible()
  await page.getByRole('button', { name: '10 局', exact: true }).click()
  await page.getByRole('button', { name: '30 局', exact: true }).click()
  const slider = page.getByRole('slider')
  const bounds = (await slider.boundingBox())!
  await page.mouse.move(bounds.x + 10, bounds.y + 60)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 30, bounds.y + 60)
  await page.mouse.up()
  await expect(slider).not.toHaveAttribute('aria-valuenow', '12')
  await page.getByRole('button', { name: '收起倍率走势' }).click()
  const panel = page.locator('#local-performance button')
  const before = await panel.getAttribute('aria-expanded')
  await panel.click()
  await expect(panel).toHaveAttribute('aria-expanded', before === 'true' ? 'false' : 'true')
  await expect(page.locator('canvas')).toHaveCount(1)
  await expect(page.locator('#trend-plot')).toHaveCount(0)
})
test('keeps local diagnostics clear of both action buttons on a short desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const monitor = page.locator('#local-performance')
  await expect(monitor).toBeVisible()
  await expect(monitor.locator('button')).toHaveAttribute('aria-expanded', 'false')
  const check = async (id: string) => {
    const button = await page.locator(id).boundingBox()
    const box = await monitor.boundingBox()
    expect(box!.y + box!.height).toBeLessThanOrEqual(button!.y)
  }
  await check('#action-btn-0')
  await page.getByRole('button', { name: '添加下注 2' }).click()
  await check('#action-btn-1')
})
