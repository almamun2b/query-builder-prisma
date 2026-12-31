import express, { type ErrorRequestHandler } from 'express';
import { listUsers, toErrorResponse } from '../validation';

export const app = express();

app.get('/users', async (req, res) => {
  res.json(await listUsers(req.query)); // { meta, data }
});

// Express 5 forwards errors from async handlers here. On Express 4, call next(error) yourself.
const onError: ErrorRequestHandler = (error, _req, res, next) => {
  try {
    const { status, body } = toErrorResponse(error);
    res.status(status).json(body);
  } catch (unexpected) {
    next(unexpected);
  }
};
app.use(onError);
