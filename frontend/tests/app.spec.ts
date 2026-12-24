import { expect, test } from '@playwright/test'
for (const width of [320, 390, 1280]) {
  test('layout and controls at ' + width + 'px', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/?perf=0')
    await expect(page.getByText('10,000.00', { exact: true })).toBeVisible()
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
  await page.getByRole('button', { name: /我的资金变动记录/ }).click()
  const rows = page.locator('#tab-my-ledger tbody tr')
  await expect(rows).toHaveCount(20)
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(rows.first()).toContainText('记录20')
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(rows).toHaveCount(6)
  await page.reload()
  await expect(page.getByRole('button', { name: /我的资金变动记录/ })).toContainText('46笔')
})
test('samples visible frames on a mobile viewport and changes game phase', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const panel = page.locator('#local-performance')
  await expect(panel).toContainText(/\d+ FPS/, { timeout: 5000 })
  await expect(page.locator('#mult-display:visible, .crash-label:visible').first()).toBeVisible({
    timeout: 8500,
  })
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
