import { test, expect } from "@playwright/test"

test("drop a file at the edge of the library to open its overview", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("heading", { name: "Route library" }).waitFor()
  const fixture = await page.request.get("/tests/fixtures/ride.gpx")
  expect(fixture.ok()).toBe(true)
  await page.evaluate(
    (xml) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([xml], "ride.gpx"))
      document
        .elementFromPoint(2, 200)
        ?.dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true }))
    },
    await fixture.text(),
  )
  await expect(page.getByText("2 segments · breaks excluded")).toBeVisible()
})

test("open a GPX, reverse, bookmark and reopen", async ({ page }) => {
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles("tests/fixtures/ride.gpx")
  await expect(page.getByText("2 segments · breaks excluded")).toBeVisible()
  await page.getByText("Start preview").click()
  await page.keyboard.press("Space")
  await page.keyboard.press("Shift+ArrowRight")
  const slider = page.getByRole("slider")
  const from = Number(await slider.getAttribute("aria-valuenow"))
  await page.keyboard.press("b")
  await page.getByPlaceholder("Optional note").fill("Gate on the right")
  await page.getByText("Save bookmark").click()
  await page.getByTitle("Reverse route", { exact: true }).click()
  const to = Number(await slider.getAttribute("aria-valuenow"))
  expect(to + from).toBeCloseTo(Number(await slider.getAttribute("aria-valuemax")))
  await page.getByTitle("Back to library").click()
  await page.reload()
  await page.getByRole("button", { name: /^Test ride/ }).click()
  await page.getByRole("button", { name: "Preview ride" }).click()
  await expect(page.getByText("Resume preview")).toBeVisible()
  await expect(page.getByTitle("Gate on the right")).toBeVisible()
  await expect(slider).toHaveAttribute("aria-valuenow", String(to))
})
test("error recovery and local playback on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles("tests/fixtures/empty.gpx")
  await expect(page.getByRole("alert")).toContainText("No playable path")
  await page.locator("input[type=file]").setInputFiles("tests/fixtures/ride.gpx")
  await page.getByText("Start preview").click()
  await expect(page.getByRole("slider")).not.toHaveAttribute("aria-valuenow", "0")
  await page.keyboard.press("Space")
  const slider = page.getByRole("slider")
  const before = Number(await slider.getAttribute("aria-valuenow"))
  await page.getByTitle("Forward 50 m").click()
  expect(Number(await slider.getAttribute("aria-valuenow"))).toBeCloseTo(before + 50)
  await page.keyboard.press("v")
  await expect(page.getByLabel("Viewing mode")).toHaveValue("Flyover")
  await expect(page.getByText("Local outline")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test("ignore saved demos and return to import after deleting the last real ride", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Drop a GPX file here" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Preview ride" })).toHaveCount(0)
  await page.locator("input[type=file]").setInputFiles("tests/fixtures/ride.gpx")
  await page.getByTitle("Back to library").click()
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("street-view-gpx")
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const tx = request.result.transaction("routes", "readwrite")
          tx.objectStore("routes").put({
            key: "sample2",
            sample: true,
            name: "Peak District Loop",
            date: Date.now() + 10000,
          })
          tx.oncomplete = () => {
            request.result.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
  )
  await page.reload()
  await expect(page.getByRole("region", { name: "Selected route" })).toContainText("Test ride")
  await expect(page.getByText("Peak District Loop")).toHaveCount(0)
  await page.getByTitle(/^Delete Test ride/).click()
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click()
  await expect(page.getByRole("heading", { name: "Drop a GPX file here" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Preview ride" })).toHaveCount(0)
  await page.getByRole("button", { name: "Settings" }).click()
  await expect(page.getByRole("dialog")).not.toContainText("Demo coverage")
})
