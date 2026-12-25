// On Vercel, keeps the function running until the promise settles, after the response is sent. Does nothing elsewhere.
export { waitUntil } from '@vercel/functions';
