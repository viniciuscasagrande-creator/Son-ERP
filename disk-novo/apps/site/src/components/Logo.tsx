/** Logo da Disk Ingressos: azul no tema claro, branca no escuro. */
export function Logo({ className = 'h-7' }: { className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-disk.png" alt="Disk Ingressos" className={`${className} w-auto dark:hidden`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-disk-branca.png" alt="Disk Ingressos" className={`${className} hidden w-auto dark:block`} />
    </>
  );
}
