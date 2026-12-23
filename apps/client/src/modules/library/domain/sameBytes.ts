/** Whether two files are the same, byte for byte. Looked at four at a time, because a file may have fifty million. */
export const isSameBytes = (a: ArrayBuffer, b: ArrayBuffer): boolean => {
  if (a.byteLength !== b.byteLength) return false;
  const whole = Math.floor(a.byteLength / 4);
  const [wordsA, wordsB] = [new Uint32Array(a, 0, whole), new Uint32Array(b, 0, whole)];
  for (let i = 0; i < whole; i += 1) if (wordsA[i] !== wordsB[i]) return false;
  const [restA, restB] = [new Uint8Array(a, whole * 4), new Uint8Array(b, whole * 4)];
  return restA.every((byte, i) => byte === restB[i]);
};
