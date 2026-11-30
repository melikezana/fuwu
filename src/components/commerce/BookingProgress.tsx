const steps = ["Hizmet", "Paket ve usta", "Gün / Saat", "Adres", "Onay"];

/** Satın alma adımları. Kartla ödemede son adım "Ödeme" eklenir; kapıda ödemede sipariş onayla biter. */
export function BookingProgress({ current, withPayment = false }: { current: number; withPayment?: boolean }) {
  const labels = [...steps, ...(withPayment ? ["Ödeme"] : [])];
  const index = Math.min(Math.max(current, 0), labels.length - 1);
  return <nav aria-label="Satın alma adımları" className="fusion-booking-progress">
    {/* Telefonda tek satır: "Adım 2/5 · Paket ve usta" + parçalı ilerleme çubuğu. */}
    <p aria-hidden className="booking-progress-label"><span>Adım {index + 1}/{labels.length}</span>{labels[index]}</p>
    <ol>
      {labels.map((label, step) => <li key={label} aria-current={step === current ? "step" : undefined} className={step < current ? "is-done" : ""}><span>{step + 1}</span>{label}</li>)}
    </ol>
  </nav>;
}
