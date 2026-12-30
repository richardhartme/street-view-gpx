import { parse } from "./route"
self.onmessage = ({ data: { xml, name } }) => {
  try {
    self.postMessage({ file: parse(xml, name) })
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
