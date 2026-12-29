import { defineConfig } from 'vitest/config';

// 純粋なゲームロジック（src/game, src/utils）のユニットテスト設定。
// React は不要なので environment は node。テストは src 内の *.test.ts に配置する。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // CI の計算機は手元の3倍ほど遅い。島をまるごと計算する検査が、既定の5秒を超えて落ちた（中身は通っていた）
    testTimeout: 60_000,
  },
});
