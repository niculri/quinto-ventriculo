// The page hiding a moment, as the browser tells it: what waits to be saved on it leaves at once.
import { act } from '@testing-library/react';

export async function pageHides(): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pageshow'));
    await Promise.resolve();
  });
}
