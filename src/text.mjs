const label = (target) => target.name || target.role;

// Plain-text sentence for a step. A flow can override it with its own "text".
export function describeStep(step, target = step.target) {
  const name = `"${label(target)}"`;
  if (step.text) return step.text;
  if (step.action === 'fill') return step.env ? `Enter your ${label(target).toLowerCase()}` : `Type "${step.value}" in ${name}`;
  if (step.action === 'select') return `Choose "${step.value}" in ${name}`;
  if (step.action === 'press') return `Press ${step.key}`;
  if (['checkbox', 'switch'].includes(target.role)) return `Tick ${name}`;
  return `${target.role === 'link' ? 'Open' : 'Click'} ${name}`;
}
