
import math, os, random
from datetime import date, timedelta
import numpy as np
import pandas as pd
import plotly.express as px
import streamlit as st
from scipy.stats import norm, chi2
from google import genai

st.set_page_config(page_title="RISKWISE AI", page_icon="📊", layout="wide")
st.markdown("""
<style>
.block-container {padding-top: 1.5rem; max-width: 1450px;}
[data-testid="stMetric"] {background:#1118270a; border:1px solid #d1d5db55; padding:16px; border-radius:12px;}
h1,h2,h3 {letter-spacing:-.03em;}
</style>
""", unsafe_allow_html=True)

ASSETS = [
 {"id":"atw","name":"Attijariwafa Bank","ticker":"ATW","class":"Moroccan Equity","weight":.17,"vol":.27,"beta":1.15},
 {"id":"iam","name":"Maroc Telecom","ticker":"IAM","class":"Moroccan Equity","weight":.14,"vol":.21,"beta":.65},
 {"id":"bcp","name":"Banque Centrale Populaire","ticker":"BCP","class":"Moroccan Equity","weight":.11,"vol":.29,"beta":1.20},
 {"id":"gov-bond","name":"Moroccan Treasury Bonds 10Y","ticker":"MA-10Y","class":"Government Bonds","weight":.22,"vol":.055,"beta":.10,"duration":7.4,"convexity":68},
 {"id":"corp-bond","name":"Corporate Bonds (IG)","ticker":"CORP-IG","class":"Corporate Bonds","weight":.13,"vol":.07,"beta":.18,"duration":4.6,"convexity":24},
 {"id":"sp500","name":"S&P 500 ETF","ticker":"SPY","class":"International Equity","weight":.12,"vol":.165,"beta":.90},
 {"id":"gold","name":"Gold (XAU/USD)","ticker":"XAU","class":"Commodity","weight":.06,"vol":.155,"beta":-.12},
 {"id":"cash","name":"Money Market / Cash","ticker":"CASH","class":"Cash","weight":.05,"vol":.004,"beta":.01},
]
SCENARIOS = [
 ("Market crash","2008-style systemic sell-off",{"atw":-.38,"iam":-.30,"bcp":-.42,"gov-bond":.04,"corp-bond":-.09,"sp500":-.35,"gold":.08,"cash":0},None),
 ("Interest rates +200 bp","Parallel upward shift of the yield curve",{"atw":-.06,"iam":-.05,"bcp":-.07,"sp500":-.08,"gold":-.04,"cash":.004},.02),
 ("Asset price decline","Local equity market −20%",{"atw":-.20,"iam":-.18,"bcp":-.22,"gov-bond":.01,"corp-bond":-.02,"sp500":-.12,"gold":-.03,"cash":0},None),
]
BASE_VALUE=1_250_000
def market_data():
    # Reproduce the source application's deterministic Mulberry32 + Box-Muller simulation.
    state=20260517
    def rand():
        nonlocal state
        state=(state+0x6D2B79F5)&0xffffffff
        t=state
        t=((t^(t>>15))*(t|1))&0xffffffff
        t^=(t+(((t^(t>>7))*(t|61))&0xffffffff))&0xffffffff
        t&=0xffffffff
        return ((t^(t>>14))&0xffffffff)/4294967296
    def gaussian():
        u=0
        while u==0: u=rand()
        v=0
        while v==0: v=rand()
        return math.sqrt(-2*math.log(u))*math.cos(2*math.pi*v)
    dates=[]; cur=date(2026,11,13)
    while len(dates)<756:
        if cur.weekday()<5: dates.insert(0,cur)
        cur-=timedelta(days=1)
    daily_vol=.16/math.sqrt(252); daily_drift=.14/252
    raw=[daily_drift+gaussian()*daily_vol+ (-(1.5+rand()*2.5)*daily_vol if rand()<.035 else 0) for _ in dates]
    avg=float(np.mean(raw)); sd=float(np.std(raw,ddof=1))
    market=[daily_drift+(x-avg)/sd*daily_vol for x in raw]
    by_asset={}
    for a in ASSETS:
        avol=a["vol"]/math.sqrt(252)
        idio=math.sqrt(max(avol**2-(a["beta"]*daily_vol)**2,1e-12))
        by_asset[a["id"]]=[a["beta"]*r+gaussian()*idio for r in market]
    returns=np.array([sum(a["weight"]*by_asset[a["id"]][i] for a in ASSETS) for i in range(len(dates))])
    vals=[1.0]
    for i in range(1,len(returns)): vals.append(vals[-1]*(1+returns[i]))
    scale=BASE_VALUE/vals[-1]
    return pd.DataFrame({"Date":pd.to_datetime(dates),"Return":returns,"Portfolio":np.array(vals)*scale})
@st.cache_data
def get_market(): return market_data()
df=get_market()
def qtile(x,p): return float(np.quantile(np.asarray(x),p,method="linear")) if len(x) else 0.0
def var_calc(returns, confidence, horizon, value, method):
    r=np.asarray(returns); mu=float(np.mean(r)); sigma=float(np.std(r,ddof=1))
    if method=="Historical":
        if horizon>1:
            hr=np.array([np.prod(1+r[i:i+horizon])-1 for i in range(len(r)-horizon+1)])
        else: hr=r
        q=qtile(hr,1-confidence); vp=max(0,-q)
        tail=hr[hr<=q]; ep=max(vp,-float(np.mean(tail)) if len(tail) else vp); obs=len(hr)
    elif method=="Parametric":
        z=norm.ppf(confidence); vp=max(0,z*sigma*math.sqrt(horizon)-mu*horizon)
        ep=max(vp,sigma*math.sqrt(horizon)*norm.pdf(z)/(1-confidence)-mu*horizon); obs=len(r)
    else:
        rng=np.random.default_rng(20261115); sims=10000
        sim=np.prod(1+rng.normal(mu,sigma,(sims,horizon)),axis=1)-1
        q=qtile(sim,1-confidence); vp=max(0,-q); tail=sim[sim<=q]
        ep=max(vp,-float(np.mean(tail)) if len(tail) else vp); obs=len(r)
    return {"VaR %":vp,"VaR MAD":vp*value,"ES %":ep,"ES MAD":ep*value,
            "Daily volatility":sigma,"Annual volatility":sigma*math.sqrt(252),"Mean daily return":mu,"Observations":obs}
def backtest(returns, confidence, value, window=250):
    points=[]
    start=min(window,len(returns)-1)
    for i in range(start,len(returns)):
        q=qtile(returns[i-window:i],1-confidence); v=max(0,-q)
        points.append((i,returns[i],returns[i]*value,v,returns[i]<-v))
    n=len(points); x=sum(p[4] for p in points); p=1-confidence
    if n==0: return points,0,0,1
    if x==0: lr=-2*n*math.log(1-p)
    elif x==n: lr=-2*n*math.log(p)
    else:
        obs=x/n; lr=-2*((n-x)*math.log(1-p)+x*math.log(p)-(n-x)*math.log(1-obs)-x*math.log(obs))
    return points,x,n,float(chi2.sf(lr,1))
def stress_results(value):
    rows=[]
    for name,sub,shocks,rate in SCENARIOS:
        total=0
        for a in ASSETS:
            if rate is not None and "duration" in a:
                shock=-a["duration"]*rate+.5*a["convexity"]*rate**2
            else: shock=shocks.get(a["id"],0)
            total += -shock*a["weight"]*value
        rows.append({"Scenario":name,"Description":sub,"Loss (MAD)":total,"Loss (%)":total/value})
    return pd.DataFrame(rows)
def snapshot(value, conf, horizon, method, result, risk_score, level, bt, stresses):
    return {"portfolio_value":value,"currency":"MAD","confidence":conf,"horizon_days":horizon,
      "method":{"Historical":"historical","Parametric":"parametric","Monte Carlo":"monteCarlo"}[method],
      "var_percent":result["VaR %"],"var_amount":result["VaR MAD"],"es_percent":result["ES %"],"es_amount":result["ES MAD"],
      "annual_volatility":result["Annual volatility"],"annual_return":float((df.Portfolio.iloc[-1]/df.Portfolio.iloc[0])**(252/(len(df)-1))-1),
      "max_drawdown":float((df.Portfolio/df.Portfolio.cummax()-1).min()*-1),"risk_score":risk_score,"risk_level":level,
      "backtest":{"violations":bt[1],"observations":bt[2],"expected_rate":1-conf},
      "top_holdings":[{"ticker":a["ticker"],"weight":a["weight"]} for a in sorted(ASSETS,key=lambda x:x["weight"],reverse=True)],
      "stress_scenarios":[{"name":r["Scenario"],"loss_percent":float(r["Loss (%)"])} for _,r in stresses.iterrows()],
      "data_source":"simulated"}
def ask_gemini(question, context, history):
    key=st.secrets.get("GEMINI_API_KEY",os.getenv("GEMINI_API_KEY",""))
    model=st.secrets.get("GEMINI_MODEL",os.getenv("GEMINI_MODEL","gemini-3.5-flash"))
    if not key: return "Gemini API key is not configured. Add GEMINI_API_KEY in Streamlit app Settings → Secrets."
    client=genai.Client(api_key=key)
    system=("You are RISKWISE's educational financial risk analyst. All portfolio data is SIMULATED, never live. "
      "Use only the supplied snapshot, never invent numbers. VaR and ES are positive loss amounts. "
      "This is educational, not investment advice. Be concise and structured.\n\nSNAPSHOT:\n"+str(context))
    contents=[{"role":"user" if role=="user" else "model","parts":[{"text":msg}]} for role,msg in history]
    contents.append({"role":"user","parts":[{"text":question}]})
    response=client.models.generate_content(model=model,contents=contents,
        config={"system_instruction":system,"temperature":.2,"max_output_tokens":1500})
    return response.text or "Gemini returned an empty response."

st.sidebar.title("RISKWISE AI")
st.sidebar.caption("Financial Risk Management Platform")
page=st.sidebar.radio("Navigation",["Dashboard","VaR Calculator","Stress Testing","Backtesting","AI Assistant"])
value=st.sidebar.number_input("Portfolio value (MAD)",min_value=1000.0,max_value=1e9,value=float(BASE_VALUE),step=25000.0)
st.sidebar.divider()
st.sidebar.caption("⚠️ Academic simulation — not live market data.")
returns=df["Return"].to_numpy()
values=df["Portfolio"].to_numpy()
annual_vol=float(np.std(returns,ddof=1)*math.sqrt(252))
annual_return=float((values[-1]/values[0])**(252/(len(values)-1))-1)
drawdown=float(-np.min(values/np.maximum.accumulate(values)-1))
hhi=sum(a["weight"]**2 for a in ASSETS)
baseline=var_calc(returns,.95,1,value,"Historical")
vol_score=min(100,annual_vol/.3*100); tail_score=min(100,baseline["VaR %"]/.04*100)
dd_score=min(100,drawdown/.3*100); conc_score=min(100,max(0,(hhi-.08)/.22*100))
risk_score=round(.4*vol_score+.3*tail_score+.18*dd_score+.12*conc_score)
level="Low" if risk_score<30 else "Moderate" if risk_score<50 else "High" if risk_score<70 else "Very High"
bt=backtest(returns,.95,value)
stresses=stress_results(value)
snap=snapshot(value,.95,1,"Historical",baseline,risk_score,level,bt,stresses)
def money(x): return f"MAD {x:,.0f}"
def pct(x): return f"{x*100:.2f}%"

st.title("RISKWISE AI")
st.caption("Portfolio risk analytics • Moroccan dirham (MAD) • Simulated data")
if page=="Dashboard":
    st.subheader("Portfolio overview")
    c=st.columns(4)
    c[0].metric("Portfolio value",money(value))
    c[1].metric("Risk score",f"{risk_score}/100",level)
    c[2].metric("Historical VaR 95% (1D)",money(baseline["VaR MAD"]))
    c[3].metric("Annual volatility",pct(annual_vol))
    left,right=st.columns([1.6,1])
    with left:
        st.markdown("#### Portfolio performance")
        chart=df[["Date","Portfolio"]].copy()
        chart["Portfolio"]*=value/BASE_VALUE
        st.plotly_chart(px.line(chart,x="Date",y="Portfolio",labels={"Portfolio":"Value (MAD)"}),use_container_width=True)
    with right:
        st.markdown("#### Asset allocation")
        alloc=pd.DataFrame(ASSETS)
        st.plotly_chart(px.pie(alloc,names="ticker",values="weight",hole=.58),use_container_width=True)
    st.markdown("#### Risk indicators")
    a,b,c=st.columns(3)
    a.metric("Annualised return",pct(annual_return))
    b.metric("Maximum drawdown",pct(drawdown))
    c.metric("Expected Shortfall 95%",money(baseline["ES MAD"]))
    st.markdown("#### Portfolio holdings")
    holdings=pd.DataFrame(ASSETS)[["name","ticker","class","weight","vol","beta"]].copy()
    holdings["weight"]=holdings["weight"].map(pct); holdings["vol"]=holdings["vol"].map(pct)
    st.dataframe(holdings,use_container_width=True,hide_index=True)
elif page=="VaR Calculator":
    st.subheader("Value at Risk (VaR) calculator")
    c1,c2,c3=st.columns(3)
    conf=c1.selectbox("Confidence level",[.90,.95,.99],index=1,format_func=lambda x:f"{x:.0%}")
    horizon=c2.selectbox("Investment horizon (days)",[1,10],index=0)
    method=c3.selectbox("Method",["Historical","Parametric","Monte Carlo"])
    result=var_calc(returns,conf,horizon,value,method)
    m=st.columns(4)
    m[0].metric("Value at Risk",money(result["VaR MAD"]),pct(result["VaR %"]))
    m[1].metric("Expected Shortfall",money(result["ES MAD"]),pct(result["ES %"]))
    m[2].metric("Daily volatility",pct(result["Daily volatility"]))
    m[3].metric("Annual volatility",pct(result["Annual volatility"]))
    st.info(f"Interpretation: at {conf:.0%} confidence over {horizon} trading day(s), the estimated loss threshold is {money(result['VaR MAD'])}. Expected Shortfall estimates the average loss in the tail beyond VaR.")
    rows=[]
    for meth in ["Historical","Parametric","Monte Carlo"]:
        r=var_calc(returns,conf,horizon,value,meth); rows.append({"Method":meth,"VaR (MAD)":r["VaR MAD"],"VaR (%)":pct(r["VaR %"]),"ES (MAD)":r["ES MAD"],"ES (%)":pct(r["ES %"])})
    st.markdown("#### Method comparison")
    st.dataframe(pd.DataFrame(rows),use_container_width=True,hide_index=True)
elif page=="Stress Testing":
    st.subheader("Stress testing")
    st.caption("Scenario shocks are assumptions, not forecasts.")
    st.dataframe(stresses.style.format({"Loss (MAD)":"{:,.0f}","Loss (%)":"{:.2%}"}),use_container_width=True,hide_index=True)
    st.plotly_chart(px.bar(stresses,x="Scenario",y="Loss (MAD)",color="Scenario",title="Portfolio loss by scenario"),use_container_width=True)
    chosen=st.selectbox("Inspect scenario",stresses["Scenario"].tolist())
    row=stresses[stresses.Scenario==chosen].iloc[0]
    st.metric("Estimated portfolio impact",money(row["Loss (MAD)"]),pct(row["Loss (%)"]))
elif page=="Backtesting":
    st.subheader("Historical VaR backtesting")
    conf=st.selectbox("Confidence level",[.90,.95,.99],index=1,format_func=lambda x:f"{x:.0%}")
    points,x,n,pval=backtest(returns,conf,value)
    stcols=st.columns(4)
    stcols[0].metric("Violations",x)
    stcols[1].metric("Out-of-sample days",n)
    stcols[2].metric("Observed violation rate",pct(x/n if n else 0))
    stcols[3].metric("Kupiec p-value",f"{pval:.4f}")
    st.success("Kupiec test: pass (not rejected at 5%)" if pval>.05 else "Kupiec test: fail (rejected at 5%)")
    if points:
        bdf=pd.DataFrame([{"Date":df.Date.iloc[i],"Actual return":r,"VaR threshold":-v,"Violation":bad} for i,r,_,v,bad in points])
        st.plotly_chart(px.scatter(bdf,x="Date",y="Actual return",color="Violation",hover_data=["VaR threshold"],title="Out-of-sample returns and VaR violations"),use_container_width=True)
else:
    st.subheader("Gemini AI risk assistant")
    st.caption("Ask questions about the simulated portfolio. The assistant interprets supplied metrics; it does not fetch live prices.")
    if "chat_history" not in st.session_state: st.session_state.chat_history=[]
    for role,msg in st.session_state.chat_history:
        with st.chat_message(role): st.markdown(msg)
    prompt=st.chat_input("Ask about VaR, volatility, stress scenarios, or portfolio risk…")
    if prompt:
        with st.chat_message("user"): st.markdown(prompt)
        with st.spinner("Gemini is analysing the portfolio…"):
            try: answer=ask_gemini(prompt,snap,st.session_state.chat_history)
            except Exception as e: answer=f"Gemini request failed: {str(e)[:300]}"
        st.session_state.chat_history.extend([("user",prompt),("assistant",answer)])
        with st.chat_message("assistant"): st.markdown(answer)
    with st.expander("Portfolio snapshot sent to Gemini"):
        st.json(snap)
st.divider()
st.caption("RISKWISE AI • Academic project • Portfolio and market history are simulated, not live data.")
