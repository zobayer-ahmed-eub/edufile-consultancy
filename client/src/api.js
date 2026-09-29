const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/,'')
export const api = async (path, options={}) => {
  const token = localStorage.getItem('edufile_token')
  const headers = {...(options.headers||{})}
  if (!(options.body instanceof FormData)) headers['Content-Type']='application/json'
  if (token) headers.Authorization=`Bearer ${token}`
  const res = await fetch(`${API}${path}`, {...options, headers})
  const data = await res.json().catch(()=>({}))
  if(!res.ok) throw new Error(data.message || `Request failed (${res.status})`)
  return data
}
export const setToken=t=>t?localStorage.setItem('edufile_token',t):localStorage.removeItem('edufile_token')
export { API }
