// Forgotten passcode: removes it, so that the next start asks for a new one with the setup code. Clients and texts stay.
import { db } from '../src/db.mjs';
import { setupCode } from '../src/http.mjs';
db.prepare("DELETE FROM setting WHERE name='passcode'").run(); db.prepare('DELETE FROM session').run(); db.prepare('DELETE FROM attempt').run();
console.log(`\n  The passcode has been removed. Start the app and choose a new one. Setup code: ${setupCode()}\n`);
