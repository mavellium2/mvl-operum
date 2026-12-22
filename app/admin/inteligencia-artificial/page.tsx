import { redirect } from 'next/navigation'

/** A IA passou a ser configurada em cada projeto (ADR-133): o endereço antigo leva à lista de projetos. */
export default function InteligenciaArtificialAntigaPage() {
  redirect('/projetos')
}
