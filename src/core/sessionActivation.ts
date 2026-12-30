/** Retry only missing/invalid bearer failures, after re-reading the client session. */
export async function activateWithSession<T>(readSession: () => Promise<boolean>, activate: () => Promise<T>): Promise<T> {
  if (!(await readSession())) throw new Error("Your sign-in session is unavailable. Please log in again.");
  try {
    return await activate();
  } catch (error) {
    if (!(error instanceof Error) || !/unauthorized/i.test(error.message)) throw error;
    if (!(await readSession())) throw error;
    return activate();
  }
}
