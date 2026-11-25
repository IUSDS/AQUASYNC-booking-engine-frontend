import { useToast } from '../../../../hooks/useToast'

/**
 * Copy text and say so. A browser that refuses (no permission, an insecure
 * origin) gets told how to do it by hand rather than a false "copied".
 */
export function useCopy() {
  const toast = useToast()
  return async (/** @type {string} */ text, /** @type {string} */ done = 'Copied to the clipboard') => {
    try {
      await navigator.clipboard.writeText(text)
      toast(done)
      return true
    } catch {
      toast('This browser didn’t allow copying — select the code and copy it yourself.')
      return false
    }
  }
}
