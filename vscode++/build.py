#!/usr/bin/env python3
# Packs this folder into a .vsix for `code --install-extension`, without
# needing Node's vsce: a vsix is a zip with a manifest and the files under
# extension/.
#
#   build.py OUTPUT.vsix

import json
import os
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
FILES = [
    'extensions.txt', 'extension.js', 'extensions.js', 'colors.js', 'sortJson.js', 'pdfPreview.js',
    'titlebar.js', 'patch.py',
]
FOLDERS = ['media', 'pdfjs']


def main():
    package = json.load(open(os.path.join(HERE, 'package.json')))
    # The extensions in extensions.txt install together with this one.
    own_id = f"{package['publisher']}.{package['name']}".lower()
    with open(os.path.join(HERE, 'extensions.txt')) as f:
        package['extensionPack'] = [
            line.strip() for line in f
            if line.split('#')[0].strip() and line.split('#')[0].strip().lower() != own_id]
    package['extensionPack'] = [line.split('#')[0].strip() for line in package['extensionPack']]
    # Where this folder is, so the installed extension reads extensions.txt
    # from the repo and picks up changes without being rebuilt.
    package['vscodeplusplus'] = {'source': HERE}
    manifest = f'''<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="{package['name']}" Version="{package['version']}" Publisher="{package['publisher']}"/>
    <DisplayName>{package['displayName']}</DisplayName>
    <Description xml:space="preserve">{package['description']}</Description>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="{package['engines']['vscode']}"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="{','.join(package['extensionPack'])}"/>
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
  </Assets>
</PackageManifest>
'''
    content_types = '''<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json"/>
  <Default Extension=".js" ContentType="application/javascript"/>
  <Default Extension=".py" ContentType="text/x-python"/>
  <Default Extension=".txt" ContentType="text/plain"/>
  <Default Extension=".mjs" ContentType="application/javascript"/>
  <Default Extension=".css" ContentType="text/css"/>
  <Default Extension=".html" ContentType="text/html"/>
  <Default Extension=".ftl" ContentType="text/plain"/>
  <Default Extension=".svg" ContentType="image/svg+xml"/>
  <Default Extension=".bcmap" ContentType="application/octet-stream"/>
  <Default Extension=".pfb" ContentType="application/octet-stream"/>
  <Default Extension=".ttf" ContentType="font/ttf"/>
  <Default Extension=".wasm" ContentType="application/wasm"/>
  <Default Extension=".icc" ContentType="application/octet-stream"/>
  <Default Extension=".gif" ContentType="image/gif"/>
  <Default Extension=".vsixmanifest" ContentType="text/xml"/>
</Types>
'''
    with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as vsix:
        vsix.writestr('[Content_Types].xml', content_types)
        vsix.writestr('extension.vsixmanifest', manifest)
        vsix.writestr('extension/package.json', json.dumps(package, indent=2) + '\n')
        names = FILES + [
            os.path.relpath(os.path.join(root, name), HERE)
            for folder in FOLDERS
            for root, _, names in os.walk(os.path.join(HERE, folder))
            for name in sorted(names)]
        for name in names:
            vsix.write(os.path.join(HERE, name), f'extension/{name}')


if __name__ == '__main__':
    main()
