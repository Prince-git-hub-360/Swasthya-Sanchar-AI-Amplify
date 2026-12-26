import dns from "node:dns";
import app from "./app.js";

dns.setDefaultResultOrder("ipv4first");

const host = process.env.HOST || "0.0.0.0";
const port = Number(process.env.PORT || 3005);

app.listen(port, host, () => {
  console.log(`Swasthya Sanchar AI Amplify server listening on http://${host}:${port}`);
});

export default app;
