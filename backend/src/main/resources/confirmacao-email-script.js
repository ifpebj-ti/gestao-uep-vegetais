(() => {
  const form = document.getElementById('confirmation-form');
  const tokenInput = document.getElementById('confirmation-token');
  const status = document.getElementById('confirmation-status');

  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const tokenFromFragment = fragment.get('token');
  if (tokenFromFragment) {
    tokenInput.value = tokenFromFragment;
  }
  window.history.replaceState(null, '', window.location.pathname);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const token = tokenInput.value.trim();
    if (!token) {
      status.textContent = 'Informe o token de confirmação.';
      return;
    }

    status.textContent = 'Confirmando e-mail…';
    try {
      const csrfResponse = await fetch('/api/auth/csrf', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!csrfResponse.ok) {
        throw new Error('csrf');
      }
      const csrf = await csrfResponse.json();
      const confirmationResponse = await fetch('/api/auth/confirmar-email', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          [csrf.headerName]: csrf.token,
        },
        body: JSON.stringify({ token }),
      });
      if (!confirmationResponse.ok) {
        throw new Error('confirmation');
      }
      status.textContent = 'E-mail confirmado com sucesso. Você já pode entrar no Terrarium.';
    } catch {
      status.textContent = 'Não foi possível confirmar este token. Verifique se ainda está válido.';
    }
  });
})();
