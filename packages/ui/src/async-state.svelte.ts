export function createAsyncState() {
  let loading = $state(false);

  let error = $state('');

  function clearError() {
    error = '';
  }

  async function run<T>(operation: () => Promise<T>): Promise<T | undefined> {
    loading = true;
    error = '';
    try {
      return await operation();
    } catch (cause) {
      error = String(cause);
      return undefined;
    } finally {
      loading = false;
    }
  }

  return {
    get loading() {
      return loading;
    },
    get error() {
      return error;
    },
    set error(value: string) {
      error = value;
    },
    clearError,
    run,
  };
}
