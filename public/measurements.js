export async function measurements(path, snapshot) {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), 2000);
  try {
    const response = await fetch(path, {signal:request.signal, credentials:'omit'});
    if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
      return await response.json();
    }
  } catch (error) {
    if (error.name !== 'AbortError' && !(error instanceof TypeError || error instanceof SyntaxError)) throw error;
  } finally {
    clearTimeout(timer);
  }
  const response = await fetch(snapshot);
  if (!response.ok) throw Error('Published results are unavailable.');
  return response.json();
}
