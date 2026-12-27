import { responseLooksLikeHtml } from '../lib/boardView'

export async function fetchAsset(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url)
  const type = response.headers.get('content-type')
  const bytes = await response.arrayBuffer()
  if (!response.ok || responseLooksLikeHtml(type, bytes) || bytes.byteLength < 16) {
    throw new Error(`Could not load ${url}`)
  }
  return bytes
}

export function marbleUrl(path: string): string {
  return `${import.meta.env.BASE_URL}marble/${path}`
}

export function jadeUrl(path: string): string {
  return `${import.meta.env.BASE_URL}jade/${path}`
}
