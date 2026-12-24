() => {
  const open = [...document.querySelectorAll('[role=dialog],[aria-modal=true],dialog[open]')].at(-1);
  [...(open?.querySelectorAll('button,[role=button]') ?? [])].find((b) => /close|cerrar|dismiss|cancel|^\s*[×✕xX]\s*$/i.test(`${b.getAttribute('aria-label') ?? ''} ${b.textContent}`))?.click();
}
