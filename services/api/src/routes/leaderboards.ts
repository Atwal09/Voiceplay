import { Router } from 'express';
import { many, one } from '../db/index.js';
import { asyncHandler } from '../lib/http.js';
import { optionalAuth } from '../lib/auth.js';
import { z } from 'zod';
import { PUBLIC_USER_SELECT, toPublicUser, type UserRow } from '../lib/users.js';
import { isOnline } from '../lib/events.js';

const router = Router();
router.use(optionalAuth);

const PERIOD_SQL = { weekly: "now() - interval '7 days'", monthly: "now() - interval '30 days'", all: 'to_timestamp(0)' } as const;
type BoardType = 'senders' | 'receivers' | 'hosts' | 'popular' | 'agencies';

const boardSchema = z.object({
  type: z.enum(['senders', 'receivers', 'hosts', 'popular', 'agencies']).default('senders'),
  period: z.enum(['weekly', 'monthly', 'all']).default('weekly'),
});

router.get('/', asyncHandler(async (req, res) => {
  const { type, period } = boardSchema.parse(req.query);
  const since = PERIOD_SQL[period];
  const limit = 50;
  const me = req.user?.id;
  let rows: Array<{ user_id: string; value: number; extra?: Record<string, unknown> }> = [];

  switch (type as BoardType) {
    case 'senders':
      rows = await many('select sender_id as user_id, sum(coins_spent)::int as value from gift_transactions where created_at > ' + since + ' group by sender_id order by value desc limit ' + limit);
      break;
    case 'receivers':
      rows = await many('select receiver_id as user_id, sum(coins_spent)::int as value from gift_transactions where created_at > ' + since + ' group by receiver_id order by value desc limit ' + limit);
      break;
    case 'hosts':
      rows = await many(
        `select t.receiver_id as user_id, sum(t.receiver_earn)::int as value, sum(t.coins_spent)::int as coins
         from gift_transactions t join users u on u.id = t.receiver_id
         where t.created_at > ${since} and t.room_id is not null and u.is_host = true
         group by t.receiver_id order by value desc limit ${limit}`,
      );
      break;
    case 'popular':
      rows = await many(`select followee_id as user_id, count(*)::int as value from follows where created_at > ${since} group by followee_id order by value desc limit ${limit}`);
      break;
    case 'agencies': {
      const agencies = await many(
        `select a.id, a.name, coalesce(sum(t.receiver_earn), 0)::int as value, count(distinct h.id)::int as hosts
         from agencies a
         left join users h on h.agency_id = a.id and h.is_host = true
         left join gift_transactions t on t.receiver_id = h.id and t.created_at > ${since}
         where a.status = 'approved'
         group by a.id, a.name order by value desc limit ${limit}`,
      );
      return res.json({ type, period, entries: agencies.map((a, i) => ({ rank: i + 1, agency: { id: a.id, name: a.name, hosts: a.hosts }, value: a.value })) });
    }
  }

  const ids = rows.map((r) => r.user_id);
  const users = ids.length ? await many<UserRow>(`select ${PUBLIC_USER_SELECT} from users u where u.id = any($1)`, [ids]) : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  const entries = rows
    .filter((r) => byId.has(r.user_id))
    .map((r, i) => ({ rank: i + 1, user: toPublicUser(byId.get(r.user_id)!), value: Number(r.value), ...(r.extra ? { extra: r.extra } : {}) }));

  let myRank: { rank: number; value: number } | null = null;
  if (me && !entries.some((e) => e.user.id === me)) {
    let mine = null;
    if (type === 'senders' || type === 'receivers') {
      const col = type === 'senders' ? 'sender_id' : 'receiver_id';
      mine = await one<{ value: number; rank: number }>(
        `with agg as (select ${col} as uid, sum(coins_spent)::int as value from gift_transactions where created_at > ${since} group by ${col})
         select value, rank() over (order by value desc)::int as rank from agg where uid = $1`,
        [me],
      );
    } else if (type === 'popular') {
      mine = await one<{ value: number; rank: number }>(
        `with agg as (select followee_id as uid, count(*)::int as value from follows where created_at > ${since} group by followee_id)
         select value, rank() over (order by value desc)::int as rank from agg where uid = $1`,
        [me],
      );
    }
    if (mine) myRank = { rank: Number(mine.rank), value: Number(mine.value) };
  }
  res.json({ type, period, entries, myRank, online: entries.filter((e) => isOnline(e.user.id)).map((e) => e.user.id) });
}));

export default router;
