// テンプレート/デモデータの手動シード用スクリプト
// 実行: npm run seed(DEMO_MODE=1 でデモStudyも投入)
import { bootstrap } from "../src/lib/bootstrap";
import { listTemplates, listStudies } from "../src/lib/db";

bootstrap();
console.log(`テンプレート数: ${listTemplates().length}`);
console.log(`調査数: ${listStudies().length}`);
console.log("シード完了。");
