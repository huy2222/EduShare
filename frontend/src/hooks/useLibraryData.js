import { useEffect, useEffectEvent, useState } from 'react'

export default function useLibraryData(key, load) {
  const [state, setState] = useState(null)
  const [retry, setRetry] = useState(0)
  // The key identifies the request. A new loader closure alone must not reload it.
  const loadData = useEffectEvent(load)
  useEffect(() => {
    let active = true
    setState(null)
    Promise.resolve().then(() => loadData())
      .then(({ result }) => { if (active) setState({ key, data: result }) })
      .catch((error) => { if (active) setState({ key, error: error.message || 'Không thể tải dữ liệu. Vui lòng thử lại.' }) })
    return () => { active = false }
  }, [key, retry])
  return { data: state?.key === key ? state.data : null, error: state?.key === key ? state.error : '', reload: () => setRetry((value) => value + 1) }
}
