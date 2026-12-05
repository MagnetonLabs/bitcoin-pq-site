CREATE TABLE IF NOT EXISTS snapshots(day date primary key,payload jsonb not null);
CREATE TABLE IF NOT EXISTS health(id text primary key,checked timestamptz not null default now(),ok boolean,detail text);
CREATE TABLE IF NOT EXISTS usage_windows(id text,bucket bigint,n int not null,primary key(id,bucket));
CREATE TABLE IF NOT EXISTS comments(id bigint generated always as identity primary key, topic text not null,body text not null,state text not null default 'pending',created timestamptz default now(),reason text);
CREATE TABLE IF NOT EXISTS inbox(id text primary key, channel text not null, thread text not null,author text not null,body text not null, public_url text, created timestamptz default now(),processed boolean default false);
CREATE TABLE IF NOT EXISTS outbox(id text primary key,channel text not null,thread text not null,destination text not null,body text not null,state text default 'queued',provider_id text,url text,created timestamptz default now());
CREATE TABLE IF NOT EXISTS subscriptions(thread text,topic text,since_sha text,recipient text,delivered boolean default false,primary key(thread,topic,recipient));
CREATE TABLE IF NOT EXISTS stops(recipient text primary key);
CREATE TABLE IF NOT EXISTS cases(id text primary key,reason text not null,created timestamptz default now(),resolved boolean default false);
CREATE TABLE IF NOT EXISTS cursors(id text primary key,value text);

CREATE TABLE IF NOT EXISTS source_docs(sha text,path text,body text not null,primary key(sha,path));

ALTER TABLE comments ADD COLUMN IF NOT EXISTS answer text;

ALTER TABLE outbox ADD COLUMN IF NOT EXISTS rfc_id text;
CREATE TABLE IF NOT EXISTS mail_receipts(event_id text primary key,outbox_id text references outbox(id),event_type text not null,occurred timestamptz not null);
CREATE TABLE IF NOT EXISTS operator_grants(digest text primary key,kind text not null,expires timestamptz not null);

CREATE TABLE IF NOT EXISTS live(branch text primary key,state jsonb not null,updated timestamptz not null default now());
CREATE TABLE IF NOT EXISTS github_deliveries(id text primary key,event text not null,received timestamptz not null default now());
CREATE TABLE IF NOT EXISTS milestones(key text primary key,day date not null,created timestamptz not null default now(),entry jsonb);
