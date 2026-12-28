// node test/android.mjs <mobile checkout> <emulator A> <emulator B>
// Build debug and androidTest APKs with CARDFOLIO_SYNC_PROBE=true
// and CARDFOLIO_API_BASE_URL=http://127.0.0.1:14613/ first.
import 'dotenv/config'
import pg from 'pg'
import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const [, , mobile, a, b] = process.argv
assert(a && b && a !== b && [a,b].every(d => /^emulator-\d+$/.test(d)))
const url = new URL(process.env.DATABASE_URL)
assert(['localhost','127.0.0.1'].includes(url.hostname))
const root = new pg.Client({connectionString:url.href})
const db = 'android_' + randomUUID().replaceAll('-', '')
const trial = randomUUID().replaceAll('-', '')
const adb = (d,...args) => execFileSync(process.env.ADB || 'adb',['-s',d,...args],
    {encoding:'utf8',timeout:360000})
const port = 'tcp:14613'
const pkg = 'com.example.cardfolio.syncprobe'
const connected = []
function run(d, phase) {
    const name = phase === 'navigation' ? 'CardfolioNavigationTest' : phase === 'srs' ? 'SrsAccountTest' : phase === 'admin' ? 'AdminFlowTest' : 'DeviceSyncTest'
    const result = adb(d,'shell','am','instrument','-w','-e','class','com.example.cardfolio.'+name,
        '-e','trial',phase === 'admin' ? trial : trial+'b','-e','phase',phase,pkg+'.test/androidx.test.runner.AndroidJUnitRunner')
    console.log(d,phase,result.replaceAll(trial,'[trial]').slice(0,800))
    assert(result.includes(phase === 'navigation' ? 'OK (5 tests)' : 'OK (1 test)'))
}
await root.connect()
try {
    await root.query('CREATE DATABASE '+db)
    url.pathname = '/'+db
    const env = {...process.env,DATABASE_URL:url.href,PORT:'14613',CARDFOLIO_TEST_DB:'yes'}
    const client = new pg.Client({connectionString:url.href})
    let server
    try {
        execFileSync(process.execPath,['src/seed.js','--initialize-empty'],{env,stdio:'inherit'})
        execFileSync(process.execPath,['test/api.mjs'],{env,stdio:'inherit'})
        await client.connect()
        await client.query("INSERT INTO users(name,email,password_hash,role) VALUES ('QA',$1,$2,'admin')",
            [trial+'@example.org',await bcrypt.hash(trial,10)])
        server = spawn(process.execPath,['src/server.js'],{env:{...env,ACCESS_TOKEN_TTL:'5s'},stdio:'inherit'})
        for (const d of [a,b]) {
            adb(d,'reverse','--no-rebind',port,port)
            connected.push(d)
            for (const path of ['debug/app-debug.apk','androidTest/debug/app-debug-androidTest.apk'])
                assert(adb(d,'install','-r',join(mobile,'app/build/outputs/apk',path)).includes('Success'))
        }
        await wait(300)
        assert.equal(server.exitCode,null)
        run(a,'admin')
        for (const p of ['A1','B1','A2','B2']) run(p.startsWith('A')?a:b,p)
        // Registration requires a fresh probe session, independent of B2 login.
        assert(adb(b,'shell','pm','clear',pkg).includes('Success'))
        run(b,'srs')
        // Real collector login for the navigation tests, scoped to the disposable database.
        const nav = trial+'bnav'
        const {rows:[collector]} = await client.query(
            "INSERT INTO users(name,email,password_hash) VALUES ('QA Collector',$1,$2) RETURNING id",
            [nav+'@example.org',await bcrypt.hash(nav,10)])
        await client.query("INSERT INTO collection_entries(user_id,card_id) VALUES ($1,'LOR-TG5')",[collector.id])
        await client.query("INSERT INTO wishlist_entries(user_id,card_id) VALUES ($1,'DLR-140')",[collector.id])
        assert(adb(a,'shell','pm','clear',pkg).includes('Success'))
        run(a,'navigation')
        assert.equal((await client.query('SELECT count(*) FROM pokemon_cards')).rows[0].count,'5447')
    } finally {
        server?.kill()
        for (const d of connected) {
            for (const action of [['reverse','--remove',port],['uninstall',pkg+'.test'],['uninstall',pkg]]) {
                try { adb(d,...action) } catch { console.warn('Check cleanup',d,action) }
            }
        }
        await client.end()
        await root.query('DROP DATABASE '+db+' WITH (FORCE)')
    }
} finally { await root.end() }
