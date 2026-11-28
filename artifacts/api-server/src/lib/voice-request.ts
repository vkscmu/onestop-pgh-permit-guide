import type { Response } from "express";

// Closing a response does not emit finish. Release exactly once on either event.
export function watchVoiceRequest(res: Response, release: () => Promise<void>) {
  const controller = new AbortController();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    controller.abort();
    res.off("finish", finish);
    res.off("close", finish);
    void release();
  };
  res.once("finish", finish);
  res.once("close", finish);
  if (res.destroyed) finish();
  return controller.signal;
}
