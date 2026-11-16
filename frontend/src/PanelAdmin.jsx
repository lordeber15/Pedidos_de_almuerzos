import { useState } from 'react';
import { ProveedorToasts } from './ui.jsx';
import Login from './admin/Login.jsx';
import Panel from './admin/Panel.jsx';

export default function PanelAdmin() {
  const [autenticado, setAutenticado] = useState(
    () => !!localStorage.getItem('token_admin')
  );

  if (!autenticado) {
    return <Login onOk={() => setAutenticado(true)} />;
  }

  return (
    <ProveedorToasts>
      <Panel
        onSalir={() => {
          localStorage.removeItem('token_admin');
          setAutenticado(false);
        }}
      />
    </ProveedorToasts>
  );
}
