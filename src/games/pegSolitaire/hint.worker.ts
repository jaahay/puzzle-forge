import { pegHint, type PegRequest } from "./hint";

self.onmessage = ({ data }: MessageEvent<{ request: PegRequest; id: number }>) => {
  self.postMessage({ id: data.id, hint: pegHint(data.request) });
};
