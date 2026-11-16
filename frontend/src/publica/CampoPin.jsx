/* PIN de 4 dígitos dibujado como casillas. El input real va encima, invisible,
   así el teclado numérico, el pegado y los lectores de pantalla funcionan. */
export default function CampoPin({ id, valor, onChange, sacudir, onFinSacudida, autoFocus, describedBy }) {
  const actual = Math.min(valor.length, 3);
  return (
    <div
      className={`pin-cajas ${sacudir ? 'sacudir' : ''}`}
      // Solo la sacudida del contenedor; las animaciones de los puntos también burbujean.
      onAnimationEnd={(e) => e.target === e.currentTarget && onFinSacudida()}
    >
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={`pin-caja ${i < valor.length ? 'llena' : ''} ${i === actual ? 'actual' : ''}`}
          aria-hidden="true"
        />
      ))}
      <input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={valor}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
        aria-describedby={describedBy}
      />
    </div>
  );
}
