import app from "./app.js";

const host = process.env.HOST || "0.0.0.0";
const port = Number(process.env.PORT || 3005);

app.listen(port, host, () => {
  console.log(`Swasthya Sanchar AI Amplify server listening on http://${host}:${port}`);
});

export default app;
