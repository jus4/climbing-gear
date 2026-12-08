{ pkgs ? import <nixpkgs> { } }:

pkgs.mkShell {
  packages = with pkgs; [
    nodejs_24 # 24.19.0, required by Vite 8, Wrangler and workerd
    pnpm # 11.27.0
    git
    curl
    jq
  ];

  shellHook = ''
    echo "climbing-products development shell"
    echo "node $(node --version) / pnpm $(pnpm --version)"
  '';
}
