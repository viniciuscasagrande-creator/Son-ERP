/** Logo da Disk Ingressos: versão azul no tema claro, branca no escuro. */
export function Logo({ className = 'h-6' }: { className?: string }) {
  return (
    <>
      <img src="/logo-disk.png" alt="Disk Ingressos" className={`${className} w-auto dark:hidden`} />
      <img src="/logo-disk-branca.png" alt="Disk Ingressos" className={`${className} hidden w-auto dark:block`} />
    </>
  );
}
