# Third-party licenses and provenance

The original CyphalQNX code uses the [MIT license](LICENSE). The files below retain their own terms. SHA-256 values are deterministic integrity checksums of the unmodified upstream bytes. Run `node scripts/verify_upstreams.mjs --online` to compare them with the pinned GitHub sources.

## o1heap · MIT

[pavel-kirienko/o1heap 3.0.0](https://github.com/pavel-kirienko/o1heap/releases/tag/3.0.0) · [`388a73fd9007300e5130c5fe352d9ce3288b6dde`](https://github.com/pavel-kirienko/o1heap/commit/388a73fd9007300e5130c5fe352d9ce3288b6dde)

| Upstream path | Vendored file | SHA-256 |
| --- | --- | --- |
| [o1heap/o1heap.c](https://github.com/pavel-kirienko/o1heap/blob/388a73fd9007300e5130c5fe352d9ce3288b6dde/o1heap/o1heap.c) | [`third_party/o1heap/o1heap.c`](third_party/o1heap/o1heap.c) | `16b1cdf64c8c999481e5a34f1688c3cd95c8f7c2b7535977e7c4211b3fc0f75a` |
| [o1heap/o1heap.h](https://github.com/pavel-kirienko/o1heap/blob/388a73fd9007300e5130c5fe352d9ce3288b6dde/o1heap/o1heap.h) | [`third_party/o1heap/o1heap.h`](third_party/o1heap/o1heap.h) | `ae5fcfd3e87393782290f527a3ba7313795e158059c4a9b31354f6c5b9abb7fd` |
| [LICENSE](https://github.com/pavel-kirienko/o1heap/blob/388a73fd9007300e5130c5fe352d9ce3288b6dde/LICENSE) | [`third_party/o1heap/LICENSE`](third_party/o1heap/LICENSE) | `9b853befdac9b2907131427795b66e0dbfdd0cfa8ecd25a58167893b8c1f0f4d` |

```text
MIT License

Copyright (c) 2020 Pavel Kirienko

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## libcanard · MIT

[OpenCyphal/libcanard v5.0.0](https://github.com/OpenCyphal/libcanard/releases/tag/v5.0.0) · [`f82291298ef19cf2ae1abee75007a5d8fae83801`](https://github.com/OpenCyphal/libcanard/commit/f82291298ef19cf2ae1abee75007a5d8fae83801)

| Upstream path | Vendored file | SHA-256 |
| --- | --- | --- |
| [libcanard/canard.c](https://github.com/OpenCyphal/libcanard/blob/f82291298ef19cf2ae1abee75007a5d8fae83801/libcanard/canard.c) | [`third_party/libcanard/canard.c`](third_party/libcanard/canard.c) | `8d877424a4f9477b3c3b9d97e59e09c2e996d42303b3a7c854ebffc87b00bfa7` |
| [libcanard/canard.h](https://github.com/OpenCyphal/libcanard/blob/f82291298ef19cf2ae1abee75007a5d8fae83801/libcanard/canard.h) | [`third_party/libcanard/canard.h`](third_party/libcanard/canard.h) | `f988b8397ed732b517f43277c71a0dc827d4d458f94fc6166b494e3f04f607e1` |
| [lib/cavl2/cavl2.h](https://github.com/OpenCyphal/libcanard/blob/f82291298ef19cf2ae1abee75007a5d8fae83801/lib/cavl2/cavl2.h) | [`third_party/libcanard/cavl2.h`](third_party/libcanard/cavl2.h) | `bf47d2fdaef7f62b183bb2657da90a917cf53c83e65aae34225e15e91b858f61` |
| [LICENSE](https://github.com/OpenCyphal/libcanard/blob/f82291298ef19cf2ae1abee75007a5d8fae83801/LICENSE) | [`third_party/libcanard/LICENSE`](third_party/libcanard/LICENSE) | `934d5e95989bc74ebdc8f58b1d3be8f5c53eab5cf625145a59fb2fad1d5bb29f` |

```text
The MIT License (MIT)

Copyright (c) 2016 OpenCyphal

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```

### Embedded cavl2.h notice (MIT)

Vendored as shipped in libcanard.

```text
/// Copyright (c) Pavel Kirienko <pavel@opencyphal.org>
///
/// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
/// documentation files (the "Software"), to deal in the Software without restriction, including without limitation
/// the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software,
/// and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
///
/// The above copyright notice and this permission notice shall be included in all copies or substantial portions of
/// the Software.
///
/// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
/// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS
/// OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
/// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## yyjson · MIT

[ibireme/yyjson 0.13.0](https://github.com/ibireme/yyjson/releases/tag/0.13.0) · [`6447536015f3d600f3d65323b10976103b337ca7`](https://github.com/ibireme/yyjson/commit/6447536015f3d600f3d65323b10976103b337ca7)

| Upstream path | Vendored file | SHA-256 |
| --- | --- | --- |
| [src/yyjson.c](https://github.com/ibireme/yyjson/blob/6447536015f3d600f3d65323b10976103b337ca7/src/yyjson.c) | [`third_party/yyjson/yyjson.c`](third_party/yyjson/yyjson.c) | `d2d58ef0a3b2267862dc363832c4f3185fd375aea933d5d3419d1a940d6ece2e` |
| [src/yyjson.h](https://github.com/ibireme/yyjson/blob/6447536015f3d600f3d65323b10976103b337ca7/src/yyjson.h) | [`third_party/yyjson/yyjson.h`](third_party/yyjson/yyjson.h) | `ef803cda5c06b8962face6dfa39c3284b3bcf3e73f4d7317664690cc779679ca` |
| [LICENSE](https://github.com/ibireme/yyjson/blob/6447536015f3d600f3d65323b10976103b337ca7/LICENSE) | [`third_party/yyjson/LICENSE`](third_party/yyjson/LICENSE) | `45e384d3d52c73cba3a64d6e6c25d47cd738cd8a55c30629e3201046eda62947` |

```text
MIT License

Copyright (c) 2020 YaoYuan <ibireme@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## xxHash · BSD-2-Clause

[Cyan4973/xxHash v0.8.4](https://github.com/Cyan4973/xxHash/releases/tag/v0.8.4) · [`c87183a77d67f7d37e3d2d1b7eaac5e7c695e4f0`](https://github.com/Cyan4973/xxHash/commit/c87183a77d67f7d37e3d2d1b7eaac5e7c695e4f0)

| Upstream path | Vendored file | SHA-256 |
| --- | --- | --- |
| [xxhash.c](https://github.com/Cyan4973/xxHash/blob/c87183a77d67f7d37e3d2d1b7eaac5e7c695e4f0/xxhash.c) | [`third_party/xxHash/xxhash.c`](third_party/xxHash/xxhash.c) | `5c3591fe6e6c86a619eb26760e9520e37a6fd5152882ab5ad93f912e2a855966` |
| [xxhash.h](https://github.com/Cyan4973/xxHash/blob/c87183a77d67f7d37e3d2d1b7eaac5e7c695e4f0/xxhash.h) | [`third_party/xxHash/xxhash.h`](third_party/xxHash/xxhash.h) | `3dc8d161e867a62d3417f7885b55fdaded8b7b497e2f165d05c94f4fe24f2ca4` |
| [LICENSE](https://github.com/Cyan4973/xxHash/blob/c87183a77d67f7d37e3d2d1b7eaac5e7c695e4f0/LICENSE) | [`third_party/xxHash/LICENSE`](third_party/xxHash/LICENSE) | `6ffedbc0f7878612d2b23589f1ff2ab15633e1df7963a5d9fc750ec5500c7e7a` |

```text
xxHash Library
Copyright (c) 2012-2021 Yann Collet
All rights reserved.

BSD 2-Clause License (https://www.opensource.org/licenses/bsd-license.php)

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice, this
  list of conditions and the following disclaimer in the documentation and/or
  other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## JetBrains Mono · OFL-1.1

[JetBrains/JetBrainsMono v2.304](https://github.com/JetBrains/JetBrainsMono/releases/tag/v2.304) · [`cd5227bd1f61dff3bbd6c814ceaf7ffd95e947d9`](https://github.com/JetBrains/JetBrainsMono/commit/cd5227bd1f61dff3bbd6c814ceaf7ffd95e947d9)

| Upstream path | Vendored file | SHA-256 |
| --- | --- | --- |
| [fonts/webfonts/JetBrainsMono-Regular.woff2](https://github.com/JetBrains/JetBrainsMono/blob/cd5227bd1f61dff3bbd6c814ceaf7ffd95e947d9/fonts/webfonts/JetBrainsMono-Regular.woff2) | [`docs/fonts/JetBrainsMono-Regular.woff2`](docs/fonts/JetBrainsMono-Regular.woff2) | `a9cb1cd82332b23a47e3a1239d25d13c86d16c4220695e34b243effa999f45f2` |
| [OFL.txt](https://github.com/JetBrains/JetBrainsMono/blob/cd5227bd1f61dff3bbd6c814ceaf7ffd95e947d9/OFL.txt) | [`docs/fonts/JetBrainsMono-Regular-OFL.txt`](docs/fonts/JetBrainsMono-Regular-OFL.txt) | `30f0c136e3c88e422d0791acd97238870f9054a9729bc34cf2ff0d4ed8cac4ad` |

```text
Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## Space Grotesk · OFL-1.1

[floriankarsten/space-grotesk 2.0.0](https://github.com/floriankarsten/space-grotesk/releases/tag/2.0.0) · [`7220f5d04813fe83babe76d4fd23e02275021280`](https://github.com/floriankarsten/space-grotesk/commit/7220f5d04813fe83babe76d4fd23e02275021280)

| Upstream path | Vendored file | SHA-256 |
| --- | --- | --- |
| [fonts/woff2/SpaceGrotesk[wght].woff2](https://github.com/floriankarsten/space-grotesk/blob/7220f5d04813fe83babe76d4fd23e02275021280/fonts/woff2/SpaceGrotesk%5Bwght%5D.woff2) | [`docs/fonts/SpaceGrotesk.woff2`](docs/fonts/SpaceGrotesk.woff2) | `8e085aa438094f11487a836652edd5c054fa6a96f63fc7c282105ee3a4b08c07` |
| [OFL.txt](https://github.com/floriankarsten/space-grotesk/blob/7220f5d04813fe83babe76d4fd23e02275021280/OFL.txt) | [`docs/fonts/SpaceGrotesk-OFL.txt`](docs/fonts/SpaceGrotesk-OFL.txt) | `564ce565c371c5e5bbf286006565a7c9aa55a9f56e7ca58d56e05d649dd61a72` |

```text
Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
