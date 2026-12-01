// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { cifrar, decifrar, finalDaChave } from '@/lib/ia/cifra'

const comSegredo = { SESSION_SECRET: 's'.repeat(40) } as unknown as NodeJS.ProcessEnv
const comChave = { IA_CHAVE_CIFRA: Buffer.alloc(32, 7).toString('base64') } as unknown as NodeJS.ProcessEnv

describe('cifra das chaves de IA', () => {
  it('cifra e decifra (AES-GCM), com IV novo a cada vez e sem a chave em claro', () => {
    const a = cifrar('sk-ant-segredo-123', comSegredo), b = cifrar('sk-ant-segredo-123', comSegredo)
    expect(a).not.toBe(b)
    expect(a).toMatch(/^v1\./)
    expect(a).not.toContain('segredo')
    expect(decifrar(a, comSegredo)).toBe('sk-ant-segredo-123')
    expect(decifrar(cifrar('x', comChave), comChave)).toBe('x')
  })
  it('chave mestra diferente ou texto adulterado não decifram', () => {
    const a = cifrar('sk-1', comSegredo)
    expect(() => decifrar(a, comChave)).toThrow()
    const partes = a.split('.'); partes[3] = Buffer.from('outra').toString('base64url')
    expect(() => decifrar(partes.join('.'), comSegredo)).toThrow()
  })
  it('exige chave mestra válida', () => {
    expect(() => cifrar('x', {} as NodeJS.ProcessEnv)).toThrow(/IA_CHAVE_CIFRA/)
    expect(() => cifrar('x', { IA_CHAVE_CIFRA: 'curta' } as unknown as NodeJS.ProcessEnv)).toThrow(/32 bytes/)
    expect(finalDaChave('sk-ant-abcd1234')).toBe('1234')
  })
})
