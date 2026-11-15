export function encodeBase64(data) {
  let value = '';
  for (let offset = 0; offset < data.length; offset += 8192) {
    value += String.fromCharCode(...data.subarray(offset, offset + 8192));
  }
  return btoa(value);
}
export function decodeBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}
