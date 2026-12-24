(node, props) => {
  const cs = getComputedStyle(node);
  return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
}
