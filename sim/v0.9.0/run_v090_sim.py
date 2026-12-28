#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v0.9.0 5년 밸런스 시뮬 실행기 — 전략 팔 × 200런(시드 900000~900199), 60일."""
import sys, os, json, time, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sim_v090 as s
import concurrent.futures as cf

OUT = '/workspace/tmp/restaurant-tycoon/sim_v090_results.json'
SEED0 = 900000
N = 200
DAYS = 60
REP_EVERY = 25

ARMS = list(s.ARMS.keys())


def _job(a):
    arm, seed = a
    t0 = time.time()
    r = s.run_one((seed, arm, DAYS, REP_EVERY))
    return arm, seed, r, time.time() - t0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--runs', type=int, default=N)
    ap.add_argument('--arms', default=','.join(ARMS))
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--resume', action='store_true')
    args = ap.parse_args()
    arms = args.arms.split(',')
    seeds = [SEED0 + i for i in range(args.runs)]
    data = {}
    if args.resume and os.path.exists(args.out):
        data = json.load(open(args.out))
    results = data.get('arms', {})
    meta = dict(version=s.APP_VERSION, seed0=SEED0, runs=args.runs, days=DAYS, rep_check_every=REP_EVERY,
                policy=dict(INVEST_FROM_DAY=s.INVEST_FROM_DAY, INVEST_RESERVE=s.INVEST_RESERVE, FAC_BUFFER=s.FAC_BUFFER,
                            FAC_START_DAY=s.FAC_START_DAY, HIRE_RESERVE=s.HIRE_RESERVE, DEV_GUARD=s.DEV_GUARD,
                            CHANNEL_ORDER=s.CHANNEL_ORDER),
                arms={k: dict(v) for k, v in s.ARMS.items()})
    for arm in arms:
        if arm in results and len(results[arm]) >= args.runs:
            print('skip', arm, flush=True); continue
        todo = [(arm, sd) for sd in seeds]
        t0 = time.time()
        got = []
        with cf.ProcessPoolExecutor(max_workers=4) as ex:
            for arm2, seed, r, dt in ex.map(_job, todo, chunksize=4):
                got.append(r)
        got.sort(key=lambda r: r['seed'])
        results[arm] = got
        data = dict(meta=meta, arms=results)
        json.dump(data, open(args.out, 'w'), ensure_ascii=False)
        print('done', arm, 'n=%d' % len(got), 'elapsed %.1fs' % (time.time() - t0), flush=True)
    print('ALL DONE', flush=True)


if __name__ == '__main__':
    main()
