/** What is in a zip whose files are only put together, by name. Read from the list at its end, as every program does. */
export const unzipped = async (zip: Uint8Array | Blob): Promise<Map<string, Uint8Array>> => {
  const bytes = zip instanceof Uint8Array ? zip : new Uint8Array(await zip.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  if (view.getUint32(end, true) !== 0x06054b50) throw new Error('This is no zip.');
  const files = new Map<string, Uint8Array>();
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('The list of files is broken.');
    const [size, nameLength, local] = [view.getUint32(at + 24, true), view.getUint16(at + 28, true), view.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error(`${name} is not where it should be.`);
    const from = local + 30 + view.getUint16(local + 26, true);
    files.set(name, bytes.subarray(from, from + size));
    at += 46 + nameLength;
  }
  return files;
};
