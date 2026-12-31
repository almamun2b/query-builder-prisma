// app/users/page.tsx - a Server Component queries directly, no API route needed.
import { listUsers } from '../validation';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function UsersPage({ searchParams }: Props) {
  const { meta, data } = await listUsers(await searchParams);
  return (
    <main>
      <h1>{meta.total} users</h1>
      <ul>
        {data.map((user) => (
          <li key={user.id}>{user.email}</li>
        ))}
      </ul>
    </main>
  );
}
