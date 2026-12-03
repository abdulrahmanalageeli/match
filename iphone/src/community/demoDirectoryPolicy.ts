export type DemoDirectoryState = Record<string, {available:boolean; canChat?:boolean; displayName?:string; profession?:string; bio?:string}>;
export type ReadDemoDirectory = () => Promise<DemoDirectoryState>;

export function demoDirectoryReader(url: string, key: string): ReadDemoDirectory {
  return async () => {
    const response = await fetch(url + '/rest/v1/rpc/wudayn_demo_directory_state', {
      method: 'POST', headers: {apikey: key, 'Content-Type': 'application/json'},
      body: '{}', cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error('تعذّر تحديث دليل الحسابات.');
    const data = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('تعذّر قراءة دليل الحسابات.');
    return data;
  };
}
