// Lets the website follow along. When it runs a script, it sets REPORT, and the lines
// starting with @ are for it instead of for people. See school-plugin.js.
export const report = (progress) => {
  if (process.env.REPORT) console.log(`@${JSON.stringify(progress)}`)
}
