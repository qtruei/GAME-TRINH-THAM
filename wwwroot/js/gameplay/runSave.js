// Serialize commits so a slower request can never overwrite a newer checkpoint.
export function createRunSave(record, offline, report) {
  const key = 'vu-dai-run-v1';
  if (offline) record = JSON.parse(localStorage.getItem(key) || 'null') || { revision: 0 };
  let chain = Promise.resolve(), stale = false, resetting = false;
  let saveFailed = false;
  async function commit(snapshot) {
    if (stale || !record) return false;
    const { runId, revision } = record;
    try {
      if (offline) {
        const current = JSON.parse(localStorage.getItem(key) || 'null');
        if ((current?.revision ?? 0) !== revision) stale = true;
        else {
          record = { revision: revision + 1, snapshot };
          localStorage.setItem(key, JSON.stringify(record));
        }
      } else {
        const response = await fetch('/api/world/save' + (snapshot ? '' : '/reset'), {
          priority: 'high',
          method: snapshot ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ runId, revision, snapshot }), keepalive: true,
        });
        if (response.status === 409) stale = true;
        else if (!response.ok) throw Error(String(response.status));
        else record = await response.json();
      }
      if (stale) report('Ván đã thay đổi ở tab khác. Tải lại trang để tiếp tục.');
      if (!stale && saveFailed) {
        saveFailed = false;
        report('');
      }
      return !stale;
    } catch (error) {
      console.warn('Lưu ván thất bại', error);
      saveFailed = true;
      report('Chưa lưu được ván. Hãy kiểm tra kết nối.');
      return false;
    }
  }
  if (!record) report('Không đọc được ván đã lưu. Tải lại trang trước khi chơi.');
  return {
    initial: record?.snapshot,
    save(snapshot) {
      if (!resetting && !stale) chain = chain.then(() => commit(snapshot));
      return chain;
    },
    async reset() {
      if (resetting) return false;
      resetting = true;
      chain = chain.then(() => commit(null));
      try { return await chain; } finally { resetting = false; }
    }
  };
}
