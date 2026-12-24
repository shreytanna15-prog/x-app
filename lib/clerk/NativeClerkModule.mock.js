/**
 * Stub for @clerk/expo's NativeClerkModule when Clerk native code is unavailable.
 */
const noop = async () => undefined;
const noopNull = async () => null;

module.exports = {
  addListener: () => undefined,
  removeListeners: () => undefined,
  configure: noop,
  getClientToken: noopNull,
  syncClientStateFromJs: noop,
};
