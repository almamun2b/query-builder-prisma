import Fastify from 'fastify';
import { listUsers, toErrorResponse } from '../validation';

export const app = Fastify();

app.get('/users', (request) => listUsers(request.query as Record<string, unknown>));

app.setErrorHandler((error, _request, reply) => {
  const { status, body } = toErrorResponse(error); // rethrows what it does not know: a 500
  return reply.status(status).send(body);
});
