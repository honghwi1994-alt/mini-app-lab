#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""sim_v095_results.json 요약 → 표(마크다운)·summary.json"""
import json, statistics as st, os

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, 'sim_v095_results.json')
OUT_JSON = os.path.join(HERE, 'sim_v095_summary.json')
OUT_MD = os.path.join(HERE, 'sim_v095_tables.md')


def med(v):
    v = [x for x in v if x is not None]
    return st.median(v) if v else None


def pct(v, q):
    v = sorted(x for x in v if x is not None)
    if not v:
        return None
    if len(v) == 1:
        return v[0]
    k = (len(v) - 1) * q
    f = int(k); c = min(f + 1, len(v) - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def won(x):
    if x is None:
        return '-'
    return '₩%s' % format(int(round(x)), ',')


def r1(x):
    return '-' if x is None else ('%.1f' % x)


def r2(x):
    return '-' if x is None else ('%.2f' % x)


GRADE_LABEL = ['0 망한 가게', '1 평범한 가게', '2 동네 맛집', '3 줄 서는 명소', '4 전설의 가게']
HAPPY = ('franchise', 'local', 'premium')


def done5(r):
    return r['days_completed'] >= 60 and r['ending'] not in ('bankrupt', 'stuck')


def arm_summary(runs):
    n = len(runs)
    done = [r for r in runs if done5(r)]
    d = dict(n=n, completed=len(done), completed_rate=len(done) / n,
             stuck=sum(1 for r in runs if r['stuck']), stuck_rate=sum(1 for r in runs if r['stuck']) / n,
             bankrupt=sum(1 for r in runs if r['bankrupt']), bankrupt_rate=sum(1 for r in runs if r['bankrupt']) / n,
             bankrupt_by30=sum(1 for r in runs if r['bank_by_30']), bankrupt_by30_rate=sum(1 for r in runs if r['bank_by_30']) / n,
             stuck_by30=sum(1 for r in runs if r['stuck'] and (r['stuck_day'] or 999) <= 30),
             rescue=sum(1 for r in runs if r['rescue_used']), rescue_rate=sum(1 for r in runs if r['rescue_used']) / n,
             rescue_by30=sum(1 for r in runs if r['rescue_by_30']), rescue_by30_rate=sum(1 for r in runs if r['rescue_by_30']) / n,
             surv30=sum(1 for r in runs if r['d30_survived']), surv30_rate=sum(1 for r in runs if r['d30_survived']) / n,
             happy=sum(1 for r in runs if r['happy_ending']), happy_rate=sum(1 for r in runs if r['happy_ending']) / n,
             fail_any=sum(1 for r in runs if r['ending'] in ('bankrupt', 'stuck')),
             fail_any_rate=sum(1 for r in runs if r['ending'] in ('bankrupt', 'stuck')) / n,
             )
    # ending distribution (all runs)
    d['ending_dist'] = {}
    for r in runs:
        k = r['ending'] or 'none'
        d['ending_dist'][k] = d['ending_dist'].get(k, 0) + 1
    d['ending_dist_done'] = {}
    for r in done:
        k = r['ending'] or 'none'
        d['ending_dist_done'][k] = d['ending_dist_done'].get(k, 0) + 1
    for key in ['cum_revenue', 'final_cash', 'cum_profit', 'avg_profit_per_day', 'avg_sat', 'avg_spend',
                'missed_per_day', 'served_per_day', 'regular_visits', 'lapses', 'regulars_final', 'regulars_peak',
                'menus', 'hidden_menus', 'fac_spend', 'fac_given_cost', 'cum_maint', 'cum_tip', 'd30_cash',
                'd30_revenue', 'd30_profit', 'last10_profit', 'branch_n', 'exchange_n', 'fuse_n', 'fuse_spend',
                'recipe_n', 'direct_n', 'pin_conv', 'pin_tip']:
        d[key] = dict(med=med([r[key] for r in runs]), p10=pct([r[key] for r in runs], 0.10),
                      p90=pct([r[key] for r in runs], 0.90))
        d[key + '_done'] = dict(med=med([r[key] for r in done]), p10=pct([r[key] for r in done], 0.10),
                                p90=pct([r[key] for r in done], 0.90))
    for key in ['cum_revenue', 'final_cash', 'cum_profit', 'avg_profit_per_day', 'avg_sat', 'avg_spend',
                'missed_per_day', 'regulars_final', 'regular_visits', 'lapses', 'menus', 'hidden_menus',
                'exchange_n', 'fuse_n', 'fuse_spend', 'recipe_n', 'direct_n', 'pin_conv', 'pin_tip']:
        d[key] = d[key + '_done']
    d['grade_dist'] = {str(g): sum(1 for r in runs if r['grade'] == g) for g in range(5)}
    d['grade_dist_done'] = {str(g): sum(1 for r in done if r['grade'] == g) for g in range(5)}
    d['grade_med'] = med([r['grade'] for r in done])
    d['grade_med_all'] = med([r['grade'] for r in runs])
    d['theme_dist_done'] = {}
    for r in done:
        d['theme_dist_done'][r['theme']] = d['theme_dist_done'].get(r['theme'], 0) + 1
    d['transform_rate'] = sum(1 for r in done if r['transform_day']) / max(1, len(done))
    d['transform_day'] = dict(med=med([r['transform_day'] for r in done if r['transform_day']]),
                              mean=(sum(r['transform_day'] for r in done if r['transform_day']) /
                                    max(1, sum(1 for r in done if r['transform_day']))),
                              n_transformed=sum(1 for r in done if r['transform_day']),
                              by30=sum(1 for r in done if r['transform_day'] and r['transform_day'] <= 30))
    d['transform_by30_all'] = sum(1 for r in runs if r['transform_day'] and r['transform_day'] <= 30)
    d['transform_cause_dist'] = {}
    for r in runs:
        if r.get('transform_cause'):
            d['transform_cause_dist'][r['transform_cause']] = d['transform_cause_dist'].get(r['transform_cause'], 0) + 1
    d['fac_done_day'] = dict(med=med([r['fac_done_day'] for r in done if r['fac_done_day']]),
                            n_done=sum(1 for r in done if r['fac_done_day']))
    d['bankrupt_day_med'] = med([r['bankrupt_day'] for r in runs if r['bankrupt_day']])
    d['stuck_day_dist'] = {}
    for r in runs:
        if r['stuck']:
            d['stuck_day_dist'][str(r['stuck_day'])] = d['stuck_day_dist'].get(str(r['stuck_day']), 0) + 1
    d['rescue_day_med'] = med([r['rescue_day'] for r in runs if r['rescue_day']])
    d['exchange_runs'] = sum(1 for r in runs if r['exchange_n'] > 0)
    d['exchange_runs_done'] = sum(1 for r in done if r['exchange_n'] > 0)
    d['exchange_total'] = sum(r['exchange_n'] for r in runs)
    d['fuse_runs'] = sum(1 for r in runs if r['fuse_n'] > 0)
    d['fuse_runs_done'] = sum(1 for r in done if r['fuse_n'] > 0)
    d['fuse_total'] = sum(r['fuse_n'] for r in runs)
    d['fuse_spend_total'] = sum(r['fuse_spend'] for r in runs)
    d['crisis_runs'] = sum(1 for r in runs if r['crisis_n'] > 0)
    d['crisis_zero_runs'] = sum(1 for r in runs if r['crisis_zero_n'] > 0)
    d['crisis_zero_ok_runs'] = sum(1 for r in runs if r['crisis_zero_ok'])
    d['crisis_zero_surv60'] = sum(1 for r in runs if r['crisis_zero_n'] > 0 and done5(r))
    d['crisis_zero_bankrupt'] = sum(1 for r in runs if r['crisis_zero_n'] > 0 and r['ending'] == 'bankrupt')
    d['crisis_zero_same_day_bankrupt'] = sum(1 for r in runs if r['ending'] == 'bankrupt' and any(
        e.get('cost', 0) == 0 and e.get('day') == r['bankrupt_day'] for e in r['crisis_choices']))
    d['crisis_total'] = sum(r['crisis_n'] for r in runs)
    d['crisis_zero_total'] = sum(r['crisis_zero_n'] for r in runs)
    d['crisis_free_key_total'] = sum(1 for r in runs for e in r['crisis_choices'] if e.get('key') == 'free')
    # F 지점
    d['branch2_runs'] = sum(1 for r in runs if r['branch_n'] >= 1)
    d['branch3_runs'] = sum(1 for r in runs if r['branch_n'] >= 2)
    d['branch2_rate'] = d['branch2_runs'] / n
    d['branch3_rate'] = d['branch3_runs'] / n
    d['branch2_day_med'] = med([r['branch2_day'] for r in runs if r['branch2_day']])
    d['branch3_day_med'] = med([r['branch3_day'] for r in runs if r['branch3_day']])
    # pinboard saturation proxy
    d['repL_med_done'] = med([r['repL'] for r in done])
    d['repL_ge90_rate'] = (sum(1 for r in done if r['repL'] >= 90.3) / max(1, len(done)))
    # 30일 생존(누적) etc
    return d


def main():
    data = json.load(open(RES))
    arms = data['arms']
    summ = {arm: arm_summary(runs) for arm, runs in arms.items()}
    json.dump(dict(meta=data['meta'], summary=summ), open(OUT_JSON, 'w'), ensure_ascii=False, indent=1)

    L = []
    A = L.append
    A('## 5년(60일) 결과 분포 — 200런')
    A('| 팔 | 60일 생존 | 파산 | 파산 중앙일 | 30일내 파산 | 스턱 | 구제대출 | 해피엔딩 |')
    A('|---|---|---|---|---|---|---|---|')
    for arm, d in summ.items():
        A('| `%s` | %d (%.1f%%) | %d (%.1f%%) | %s | %d (%.1f%%) | %d | %d (%.1f%%) | %d (%.1f%%) |' % (
            arm, d['completed'], d['completed_rate'] * 100, d['bankrupt'], d['bankrupt_rate'] * 100,
            ('%.0f' % d['bankrupt_day_med']) if d['bankrupt_day_med'] else '-',
            d['bankrupt_by30'], d['bankrupt_by30_rate'] * 100, d['stuck'],
            d['rescue'], d['rescue_rate'] * 100, d['happy'], d['happy_rate'] * 100))
    A('')
    A('## 60일 생존 런 기준 — 중앙값 (p10 / p90)')
    A('| 팔 | n | 누적 매출 | 최종 현금 | 누적 순이익 | 일평균 순이익 | 평균 만족도 | 평균 객단가 | 단골(최종) |')
    A('|---|---|---|---|---|---|---|---|---|')
    for arm, d in summ.items():
        def f(k, fmt=won):
            v = d[k]
            return '%s (%s / %s)' % (fmt(v['med']), fmt(v['p10']), fmt(v['p90']))
        A('| `%s` | %d | %s | %s | %s | %s | %s | %s | %s |' % (
            arm, d['completed'], f('cum_revenue'), f('final_cash'), f('cum_profit'),
            f('avg_profit_per_day'), r1(d['avg_sat']['med']), won(d['avg_spend']['med']),
            r1(d['regulars_final']['med'])))
    A('')
    A('## 변신·메뉴·단골·교환·합성 (60일 생존 런 기준)')
    A('| 팔 | 변신율 | 변신일 중앙 | 변신 30일내(전체) | 메뉴 수 | 히든 | 단골 방문 | 이탈 | 카드교환(런/회) | 합성(런/회) | 합성비 |')
    A('|---|---|---|---|---|---|---|---|---|---|---|')
    for arm, d in summ.items():
        A('| `%s` | %.1f%% | %s | %d | %s | %s | %s | %s | %d / %d | %d / %d | %s |' % (
            arm, d['transform_rate'] * 100,
            ('%.1f' % d['transform_day']['med']) if d['transform_day']['med'] is not None else '-',
            d['transform_by30_all'], r1(d['menus']['med']), r1(d['hidden_menus']['med']),
            r1(d['regular_visits']['med']), r1(d['lapses']['med']),
            d['exchange_runs_done'], int(d['exchange_n']['med'] or 0),
            d['fuse_runs_done'], int(d['fuse_n']['med'] or 0), won(d['fuse_spend']['med'])))
    A('')
    A('## 엔딩 분포 (전체 200런)')
    A('| 팔 | franchise | local | premium | stagnant | old_spot | decline | bankrupt | stuck |')
    A('|---|---|---|---|---|---|---|---|---|')
    for arm, d in summ.items():
        e = d['ending_dist']
        A('| `%s` | %d | %d | %d | %d | %d | %d | %d | %d |' % (
            arm, e.get('franchise', 0), e.get('local', 0), e.get('premium', 0), e.get('stagnant', 0),
            e.get('old_spot', 0), e.get('decline', 0), e.get('bankrupt', 0), e.get('stuck', 0)))
    A('')
    A('## 위기·지점·변신 원인')
    A('| 팔 | 위기 발생 런 | ₩0 대처 런 | ₩0 대처 후 60일 생존 | ₩0 대처 후 파산 | 위기 총/₩0 | free 대처 | F 2호점 | F 3호점 | 변신 원인(15+1 / 2등급+10) |')
    A('|---|---|---|---|---|---|---|---|---|---|')
    for arm, d in summ.items():
        c = d['transform_cause_dist']
        A('| `%s` | %d | %d | %d | %d | %d / %d | %d | %d (%.1f%%) | %d (%.1f%%) | %d / %d |' % (
            arm, d['crisis_runs'], d['crisis_zero_runs'], d['crisis_zero_surv60'], d['crisis_zero_bankrupt'],
            d['crisis_total'], d['crisis_zero_total'], d['crisis_free_key_total'],
            d['branch2_runs'], d['branch2_rate'] * 100, d['branch3_runs'], d['branch3_rate'] * 100,
            c.get('image15_fac1', 0), c.get('grade2_image10', 0)))
    A('')
    A('## 30일(1년차) 시점 — 60일 생존 런 기준 중앙값')
    A('| 팔 | 30일 현금 | 30일 누적 매출 | 30일 누적 이익 | 30일 생존율(전체) | 구제대출(30일내) |')
    A('|---|---|---|---|---|---|')
    for arm, d in summ.items():
        A('| `%s` | %s | %s | %s | %.1f%% | %d (%.1f%%) |' % (
            arm, won(d['d30_cash']['med']), won(d['d30_revenue']['med']), won(d['d30_profit']['med']),
            d['surv30_rate'] * 100, d['rescue_by30'], d['rescue_by30_rate'] * 100))
    open(OUT_MD, 'w').write('\n'.join(L))
    print('saved', OUT_MD, OUT_JSON)
    print('quick main:')
    for arm in ['idle', 'active_no_fac', 'active_F', 'active_L', 'active_P', 'given_F', 'given_L', 'given_P']:
        d = summ[arm]
        print(arm, 'surv60=%.1f%%' % (d['completed_rate'] * 100), 'bank=%.1f%%' % (d['bankrupt_rate'] * 100),
              'bankday', d['bankrupt_day_med'], 'stuck', d['stuck'], 'happy=%.1f%%' % (d['happy_rate'] * 100),
              'cash', d['final_cash']['med'], 'profit', d['cum_profit']['med'], 'avg', d['avg_profit_per_day']['med'],
              'trans', d['transform_day']['med'], 'exch_runs', d['exchange_runs_done'], 'fuse_runs', d['fuse_runs_done'])


if __name__ == '__main__':
    main()
