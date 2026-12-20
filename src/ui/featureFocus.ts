/** The Skills tab is unmounted during navigation. Consume the requested owner
 * in an effect once the new tab has mounted (including React strict mode). */
let requested: string | undefined;

export function requestFeature(id: string) {
  requested = id;
}

export function consumeFeature() {
  const value = requested;
  requested = undefined;
  return value;
}
