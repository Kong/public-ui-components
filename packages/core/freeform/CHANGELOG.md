# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.19.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.19.1...%40kong-ui-public%2Ffreeform%400.19.2) (2026-12-31)

### Bug Fixes

* **freeform:** fix ArrayField, ForeignField, SwitchField and EnumField edge cases [KM-4036] ([#4255](https://github.com/Kong/public-ui-components/issues/4255)) ([1eb4fcc](https://github.com/Kong/public-ui-components/commit/1eb4fcc70e9aec0021fa0abc3252e17d6a430e9a))


## [0.19.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.19.0...%40kong-ui-public%2Ffreeform%400.19.1) (2026-12-29)

### Bug Fixes

* **freeform:** align MapInput controls and focus the value on Enter [KM-4097] ([#4271](https://github.com/Kong/public-ui-components/issues/4271)) ([db24cad](https://github.com/Kong/public-ui-components/commit/db24cad8e8cc0987df4cb923a4f0cace1f1f286f))


# [0.19.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.18.4...%40kong-ui-public%2Ffreeform%400.19.0) (2026-12-28)

### Features

* **freeform:** expose a standalone MapInput for editable key-value entries ([#4257](https://github.com/Kong/public-ui-components/issues/4257)) ([6588ca6](https://github.com/Kong/public-ui-components/commit/6588ca616430a82ce155cef0d139bde117812d69))


## [0.18.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.18.3...%40kong-ui-public%2Ffreeform%400.18.4) (2026-12-28)

### Bug Fixes

* **freeform:** sanitize label tooltip content before rendering ([#4259](https://github.com/Kong/public-ui-components/issues/4259)) ([35aaf7b](https://github.com/Kong/public-ui-components/commit/35aaf7b66baba126d9a0e1ed41206d8cf5467419))


## [0.18.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.18.2...%40kong-ui-public%2Ffreeform%400.18.3) (2026-12-24)

### Bug Fixes

* **freeform:** hide fields whose render-rule dependency is hidden [KM-4035] ([#4250](https://github.com/Kong/public-ui-components/issues/4250)) ([e2d03e6](https://github.com/Kong/public-ui-components/commit/e2d03e627dc18697a336026b3633a800a91b91d5))
* **freeform:** keep field attrs reactive to prop changes [KM-4037] ([#4252](https://github.com/Kong/public-ui-components/issues/4252)) ([17c68ae](https://github.com/Kong/public-ui-components/commit/17c68ae1af765f99c7e83b95d6d9575664dd2b56))
* **freeform:** keep map entries in subtree defaults [KM-4034] ([#4251](https://github.com/Kong/public-ui-components/issues/4251)) ([5cf5292](https://github.com/Kong/public-ui-components/commit/5cf5292f01a7ccfea52043b3df04a8f02479afa3))


## [0.18.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.18.1...%40kong-ui-public%2Ffreeform%400.18.2) (2026-12-23)

### Bug Fixes

* **entities-plugins:** reload the plugin form when the plugin type changes [KM-4025] ([#4247](https://github.com/Kong/public-ui-components/issues/4247)) ([482ddb4](https://github.com/Kong/public-ui-components/commit/482ddb480709dacee0c3b886367157f2f880ff53))


## [0.18.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.18.0...%40kong-ui-public%2Ffreeform%400.18.1) (2026-12-19)

**Note:** Version bump only for package @kong-ui-public/freeform





# [0.18.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.10...%40kong-ui-public%2Ffreeform%400.18.0) (2026-12-18)

* chore(freeform)!: remove the unused Cypress form filler [KM-3977] (#4232) ([7bc6a67](https://github.com/Kong/public-ui-components/commit/7bc6a67808eadf09a5320ae2c2e7e118348c5ae8)), closes [#4232](https://github.com/Kong/public-ui-components/issues/4232) [#4230](https://github.com/Kong/public-ui-components/issues/4230)

### BREAKING CHANGES

* `@kong-ui-public/freeform/filler/cypress` and
  `@kong-ui-public/entities-plugins/filler/cypress` are removed. Use the
  `/filler/playwright` export instead.

  * ci: don't treat Cypress specs removed with their directory as migrated [KM-3977]

  The migration check required a `*.browser.spec.ts` for every deleted
  `*.cy.ts`, so removing a feature along with its Cypress specs failed it. A
  spec whose whole directory is gone at HEAD is now listed as removed instead
  of checked. A spec deleted from a directory that still exists is checked as
  before.

  * chore(freeform): drop the Cypress component test scripts [KM-3977]

  The package has no Cypress spec left: its component specs run in Vitest
  Browser Mode ([#4230](https://github.com/Kong/public-ui-components/issues/4230)), and the Cypress filler specs are removed with the
  filler.

  * test(freeform): cover the expression array branch of the Playwright filler [KM-3977]

  The removed Cypress filler spec was the only one that filled an array of
  expressions, so port its case to the Playwright filler spec. `FormWrapper`
  takes the form data, as the rows come from the source array.

  * ci: warn about Cypress specs removed with their directory [KM-3977]

  Address review: the check can't tell a directory removed with its code from
  one moved elsewhere, so a skipped spec is a warning the PR must explain, not
  a silent pass.


## [0.17.10](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.9...%40kong-ui-public%2Ffreeform%400.17.10) (2026-12-18)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.17.9](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.8...%40kong-ui-public%2Ffreeform%400.17.9) (2026-12-17)

### Bug Fixes

* **deps:** update all non-major dependencies with stable versions (patch) ([#4065](https://github.com/Kong/public-ui-components/issues/4065)) ([6e59617](https://github.com/Kong/public-ui-components/commit/6e596171525fe89045165a9dc3ad3fef73d55d21))


## [0.17.8](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.7...%40kong-ui-public%2Ffreeform%400.17.8) (2026-12-17)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.17.7](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.6...%40kong-ui-public%2Ffreeform%400.17.7) (2026-12-16)

### Bug Fixes

* **deps:** update all non-major dependencies with stable versions ([#4209](https://github.com/Kong/public-ui-components/issues/4209)) ([6abba32](https://github.com/Kong/public-ui-components/commit/6abba323030b52e35458ef51df6810516c5e0e4a))


## [0.17.6](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.5...%40kong-ui-public%2Ffreeform%400.17.6) (2026-12-16)

### Bug Fixes

* **monaco-editor:** resolve CEL index access and suggest indexed members ([#4179](https://github.com/Kong/public-ui-components/issues/4179)) ([285b655](https://github.com/Kong/public-ui-components/commit/285b65507c71d17da2e85d2b9828a6337b6ab9d7)), closes [#4178](https://github.com/Kong/public-ui-components/issues/4178)


## [0.17.5](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.4...%40kong-ui-public%2Ffreeform%400.17.5) (2026-12-15)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.17.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.3...%40kong-ui-public%2Ffreeform%400.17.4) (2026-12-09)

### Bug Fixes

* **freeform:** show a record error only where the fields it names are rendered [KM-3900] ([#4177](https://github.com/Kong/public-ui-components/issues/4177)) ([925d107](https://github.com/Kong/public-ui-components/commit/925d10753022f2b7e37415db32be51f67294bae5))


## [0.17.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.2...%40kong-ui-public%2Ffreeform%400.17.3) (2026-12-08)

### Bug Fixes

* **entities-plugins:** show field errors on the OpenID Connect custom controls [KM-3857] ([#4165](https://github.com/Kong/public-ui-components/issues/4165)) ([5e8cd13](https://github.com/Kong/public-ui-components/commit/5e8cd139eb0161cd1199693d7b3ad97e61b9c92f))


## [0.17.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.1...%40kong-ui-public%2Ffreeform%400.17.2) (2026-12-07)

### Bug Fixes

* **entities-plugins:** show field errors on custom plugin form controls [KM-3795] ([#4125](https://github.com/Kong/public-ui-components/issues/4125)) ([3878429](https://github.com/Kong/public-ui-components/commit/38784291f2536f78252ebc461f86b4677bb99a48))


## [0.17.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.17.0...%40kong-ui-public%2Ffreeform%400.17.1) (2026-12-07)

**Note:** Version bump only for package @kong-ui-public/freeform





# [0.17.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.8...%40kong-ui-public%2Ffreeform%400.17.0) (2026-12-04)

### Features

* **freeform:** converge reveal containers into one self-opening mechanism [KM-3846] ([#4158](https://github.com/Kong/public-ui-components/issues/4158)) ([bb0ac51](https://github.com/Kong/public-ui-components/commit/bb0ac51ccc5400233d91e9a45940d778ec857ef9))


## [0.16.8](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.7...%40kong-ui-public%2Ffreeform%400.16.8) (2026-12-04)

### Bug Fixes

* **deps:** override dompurify to 3.5.1 to fix SAFE_FOR_TEMPLATES bypass (GHSA-hrxw-jjj6-2g2j) ([#4159](https://github.com/Kong/public-ui-components/issues/4159)) ([b31dff0](https://github.com/Kong/public-ui-components/commit/b31dff0ebb5b55e03d881cbe611d4183099903ce))


## [0.16.7](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.6...%40kong-ui-public%2Ffreeform%400.16.7) (2026-12-04)

### Bug Fixes

* **entities-plugins:** keep a focused field above the sticky form actions [KM-3791] ([#4146](https://github.com/Kong/public-ui-components/issues/4146)) ([b020f57](https://github.com/Kong/public-ui-components/commit/b020f57bd7a5da023107813acb88d6c664429793))


## [0.16.6](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.5...%40kong-ui-public%2Ffreeform%400.16.6) (2026-12-03)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.16.5](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.4...%40kong-ui-public%2Ffreeform%400.16.5) (2026-12-02)

### Bug Fixes

* **entities-plugins:** keep request limit errors on their rows [KM-3793] ([#4124](https://github.com/Kong/public-ui-components/issues/4124)) ([0839049](https://github.com/Kong/public-ui-components/commit/0839049cff8d538b1677764a399aa8c97af1052e))


## [0.16.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.3...%40kong-ui-public%2Ffreeform%400.16.4) (2026-12-01)

### Bug Fixes

* **deps:** update dependency @kong/icons to ^1.65.0 ([#4144](https://github.com/Kong/public-ui-components/issues/4144)) ([d685d3d](https://github.com/Kong/public-ui-components/commit/d685d3d82f20b09eea9681f8a3c91b63b7b25039))


## [0.16.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.2...%40kong-ui-public%2Ffreeform%400.16.3) (2026-12-01)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.16.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.1...%40kong-ui-public%2Ffreeform%400.16.2) (2026-12-01)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.16.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.16.0...%40kong-ui-public%2Ffreeform%400.16.1) (2026-12-01)

**Note:** Version bump only for package @kong-ui-public/freeform





# [0.16.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.15.0...%40kong-ui-public%2Ffreeform%400.16.0) (2026-11-30)

### Bug Fixes

* **freeform:** prevent object field label toggle when not added [KM-3816] ([#4131](https://github.com/Kong/public-ui-components/issues/4131)) ([f6abb40](https://github.com/Kong/public-ui-components/commit/f6abb40d7f6d778bc0a546ea9c6d88410a9f7061))

### Features

* **freeform:** reveal fields inside closed containers [KM-3757] ([#4118](https://github.com/Kong/public-ui-components/issues/4118)) ([097f27e](https://github.com/Kong/public-ui-components/commit/097f27e08f8c1c1551fea289f62622feb0cafd84))


# [0.15.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.14.4...%40kong-ui-public%2Ffreeform%400.15.0) (2026-11-26)

### Features

* **freeform:** support enum keys in map fields [KM-3641] ([#4128](https://github.com/Kong/public-ui-components/issues/4128)) ([8d38d6d](https://github.com/Kong/public-ui-components/commit/8d38d6dbd6890cc30d395ea6fdb9ba65d073f857))


## [0.14.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.14.3...%40kong-ui-public%2Ffreeform%400.14.4) (2026-11-26)

### Bug Fixes

* **entities-plugins:** show field errors on scope entity selects [KM-3792] ([#4123](https://github.com/Kong/public-ui-components/issues/4123)) ([5f93649](https://github.com/Kong/public-ui-components/commit/5f93649cdad42b2a7319bef7e48b90ab87d26916))


## [0.14.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.14.2...%40kong-ui-public%2Ffreeform%400.14.3) (2026-11-25)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.14.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.14.1...%40kong-ui-public%2Ffreeform%400.14.2) (2026-11-23)

### Bug Fixes

* **deps:** update all non-major dependencies with stable versions ([#4107](https://github.com/Kong/public-ui-components/issues/4107)) ([21e8222](https://github.com/Kong/public-ui-components/commit/21e82223502bb5d3c072f44663c507f1cb948254))


## [0.14.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.14.0...%40kong-ui-public%2Ffreeform%400.14.1) (2026-11-22)

**Note:** Version bump only for package @kong-ui-public/freeform





# [0.14.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.13.1...%40kong-ui-public%2Ffreeform%400.14.0) (2026-11-20)

### Bug Fixes

* **freeform:** show CEL diagnostics inline ([#4101](https://github.com/Kong/public-ui-components/issues/4101)) ([d5476ae](https://github.com/Kong/public-ui-components/commit/d5476ae58f7e237ed8a403fbcbfc9c7760488c7d))

### Features

* **freeform:** drop an error once a value it is about changes [KM-3728] ([#4097](https://github.com/Kong/public-ui-components/issues/4097)) ([781ff1d](https://github.com/Kong/public-ui-components/commit/781ff1d94803931e898650597ea9a7f5e5f2c51a))


## [0.13.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.13.0...%40kong-ui-public%2Ffreeform%400.13.1) (2026-11-20)

### Bug Fixes

* **freeform:** focus the revealed field's control, add a form-append slot [KM-3728] ([#4096](https://github.com/Kong/public-ui-components/issues/4096)) ([bbb1809](https://github.com/Kong/public-ui-components/commit/bbb1809aa9e3fb292100a9a789f6fdbbec8dfd32))


# [0.13.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.12.2...%40kong-ui-public%2Ffreeform%400.13.0) (2026-11-19)

### Features

* **freeform:** add CEL inputs and autofiller support ([#4082](https://github.com/Kong/public-ui-components/issues/4082)) ([fdac827](https://github.com/Kong/public-ui-components/commit/fdac827da6132db60f0227f35dd5a2db781e9b68))


## [0.12.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.12.1...%40kong-ui-public%2Ffreeform%400.12.2) (2026-11-19)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.12.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.12.0...%40kong-ui-public%2Ffreeform%400.12.1) (2026-11-18)

**Note:** Version bump only for package @kong-ui-public/freeform





# [0.12.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.11.2...%40kong-ui-public%2Ffreeform%400.12.0) (2026-11-17)

### Features

* **freeform:** match errors to rendered fields and reveal into sections ([#4070](https://github.com/Kong/public-ui-components/issues/4070)) ([40b824d](https://github.com/Kong/public-ui-components/commit/40b824de55826a0376a04475995f65c3f3398c6a))


## [0.11.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.11.1...%40kong-ui-public%2Ffreeform%400.11.2) (2026-11-15)

### Bug Fixes

* **deps:** update dependency @vueuse/core to v15 ([#4069](https://github.com/Kong/public-ui-components/issues/4069)) ([4540ed7](https://github.com/Kong/public-ui-components/commit/4540ed73176ad518af2fef9bb4f0d1517db0f0cc))


## [0.11.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.11.0...%40kong-ui-public%2Ffreeform%400.11.1) (2026-11-15)

**Note:** Version bump only for package @kong-ui-public/freeform





# [0.11.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.10.0...%40kong-ui-public%2Ffreeform%400.11.0) (2026-11-13)

### Features

* **freeform:** show errors on the fields they belong to ([#4057](https://github.com/Kong/public-ui-components/issues/4057)) ([e5d4973](https://github.com/Kong/public-ui-components/commit/e5d49739025cd9eec15fbf2df8acc14d436f0b42))


# [0.10.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.9.0...%40kong-ui-public%2Ffreeform%400.10.0) (2026-11-13)

### Features

* **freeform:** link entity check fields and animate the reveal ([#4058](https://github.com/Kong/public-ui-components/issues/4058)) ([9a3bd80](https://github.com/Kong/public-ui-components/commit/9a3bd809250767be5de120cc8a57610f06ff6420))


# [0.9.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.8.6...%40kong-ui-public%2Ffreeform%400.9.0) (2026-11-12)

### Features

* **freeform:** reveal a field by its data path ([#4055](https://github.com/Kong/public-ui-components/issues/4055)) ([8b24326](https://github.com/Kong/public-ui-components/commit/8b24326d681e9a797f446c7e654355fc8f2b84c1))


## [0.8.6](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.8.5...%40kong-ui-public%2Ffreeform%400.8.6) (2026-11-10)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.8.5](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.8.4...%40kong-ui-public%2Ffreeform%400.8.5) (2026-11-10)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.8.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.8.3...%40kong-ui-public%2Ffreeform%400.8.4) (2026-11-09)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.8.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.8.2...%40kong-ui-public%2Ffreeform%400.8.3) (2026-11-05)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.8.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.8.1...%40kong-ui-public%2Ffreeform%400.8.2) (2026-11-04)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.8.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.8.0...%40kong-ui-public%2Ffreeform%400.8.1) (2026-11-03)

### Bug Fixes

* **deps:** update all non-major dependencies with stable versions ([#3997](https://github.com/Kong/public-ui-components/issues/3997)) ([d3930a6](https://github.com/Kong/public-ui-components/commit/d3930a66727db8eeb1f127fd3b8fa50041981582))


# [0.8.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.7.4...%40kong-ui-public%2Ffreeform%400.8.0) (2026-11-02)

### Features

* **entities-plugins:** add datakit call node error handling [KM-3270] ([#3967](https://github.com/Kong/public-ui-components/issues/3967)) ([46026d3](https://github.com/Kong/public-ui-components/commit/46026d315c7fe2b619a1f0738d89f4a4a21df69a))


## [0.7.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.7.3...%40kong-ui-public%2Ffreeform%400.7.4) (2026-11-01)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.7.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.7.2...%40kong-ui-public%2Ffreeform%400.7.3) (2026-10-31)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.7.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.7.1...%40kong-ui-public%2Ffreeform%400.7.2) (2026-10-30)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.7.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.7.0...%40kong-ui-public%2Ffreeform%400.7.1) (2026-10-29)

### Bug Fixes

* **deps:** update non-major [@kong](https://github.com/kong) dependencies with stable versions ([#3984](https://github.com/Kong/public-ui-components/issues/3984)) ([f56d9eb](https://github.com/Kong/public-ui-components/commit/f56d9ebdcb28ec4a26e63bfef2ebc4ace1ae3fec))


# [0.7.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.6.1...%40kong-ui-public%2Ffreeform%400.7.0) (2026-10-28)

### Features

* **entities-plugins:** swap credential_claim/credential_claims by AIGW runtime version ([#3969](https://github.com/Kong/public-ui-components/issues/3969)) ([e95e525](https://github.com/Kong/public-ui-components/commit/e95e525b0af88487072756aece044c1cf217a5d9))


## [0.6.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.6.0...%40kong-ui-public%2Ffreeform%400.6.1) (2026-10-28)

### Bug Fixes

* **freeform:** hide object field collapse toggle until added ([#3981](https://github.com/Kong/public-ui-components/issues/3981)) ([a182bb9](https://github.com/Kong/public-ui-components/commit/a182bb9ef311366c8bb6535961df460b4f274bf9))


# [0.6.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.7...%40kong-ui-public%2Ffreeform%400.6.0) (2026-10-27)

### Features

* **freeform:** version-gate expression fields via min_ai_gateway_version ([#3961](https://github.com/Kong/public-ui-components/issues/3961)) ([a27dd55](https://github.com/Kong/public-ui-components/commit/a27dd553a7d41b2f7c55b9d4e41f43f2d96dc2f8))


## [0.5.7](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.6...%40kong-ui-public%2Ffreeform%400.5.7) (2026-10-26)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.5.6](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.5...%40kong-ui-public%2Ffreeform%400.5.6) (2026-10-26)

### Bug Fixes

* **freeform:** keep ObjectField toggle enabled for required fields without a value ([#3970](https://github.com/Kong/public-ui-components/issues/3970)) ([021eb3f](https://github.com/Kong/public-ui-components/commit/021eb3fa6b23e6ca8a4de95ff125443d7872a22b))


## [0.5.5](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.4...%40kong-ui-public%2Ffreeform%400.5.5) (2026-10-25)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.5.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.3...%40kong-ui-public%2Ffreeform%400.5.4) (2026-10-23)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.5.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.2...%40kong-ui-public%2Ffreeform%400.5.3) (2026-10-22)

### Bug Fixes

* **page-layout:** new appearance title font size ([#3958](https://github.com/Kong/public-ui-components/issues/3958)) ([8e79763](https://github.com/Kong/public-ui-components/commit/8e797631f0b732bdd732cdd71637f3102e061e05))


## [0.5.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.1...%40kong-ui-public%2Ffreeform%400.5.2) (2026-10-21)

### Bug Fixes

* pnpm audit ([#3953](https://github.com/Kong/public-ui-components/issues/3953)) ([98b7568](https://github.com/Kong/public-ui-components/commit/98b75683c7b7efec42f5052bec86711d00e3c6bb))


## [0.5.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.5.0...%40kong-ui-public%2Ffreeform%400.5.1) (2026-10-19)

### Bug Fixes

* **sandbox-layout:** theme picker mono lime ([#3948](https://github.com/Kong/public-ui-components/issues/3948)) ([6c2dc62](https://github.com/Kong/public-ui-components/commit/6c2dc6299adc77e0ae0e004eea993bf1d6bf29d2))


# [0.5.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.4.6...%40kong-ui-public%2Ffreeform%400.5.0) (2026-10-14)

### Features

* **entities-shared:** render JSON endpoint in KCodeBlock actions slot [KM-3402] ([#3930](https://github.com/Kong/public-ui-components/issues/3930)) ([0961b0e](https://github.com/Kong/public-ui-components/commit/0961b0e107deffb0a8a5be7b966da7a462e3797f))


## [0.4.6](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.4.5...%40kong-ui-public%2Ffreeform%400.4.6) (2026-10-13)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.4.5](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.4.4...%40kong-ui-public%2Ffreeform%400.4.5) (2026-10-12)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.4.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.4.3...%40kong-ui-public%2Ffreeform%400.4.4) (2026-10-12)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.4.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.4.2...%40kong-ui-public%2Ffreeform%400.4.3) (2026-10-12)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.4.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.4.1...%40kong-ui-public%2Ffreeform%400.4.2) (2026-10-09)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.4.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.4.0...%40kong-ui-public%2Ffreeform%400.4.1) (2026-10-08)

### Bug Fixes

* **freeform:** use new switch value when toggling ObjectField ([#3907](https://github.com/Kong/public-ui-components/issues/3907)) ([70f8191](https://github.com/Kong/public-ui-components/commit/70f8191fcd57accfd0339d1da0867838a1c06403))


# [0.4.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.9...%40kong-ui-public%2Ffreeform%400.4.0) (2026-10-08)

### Features

* **freeform:** re-expose KLabel #label slot across all field components ([#3892](https://github.com/Kong/public-ui-components/issues/3892)) ([1fae50a](https://github.com/Kong/public-ui-components/commit/1fae50aeabdaee7be7b40060592331bf65269b41)), closes [#label](https://github.com/Kong/public-ui-components/issues/label)


## [0.3.9](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.8...%40kong-ui-public%2Ffreeform%400.3.9) (2026-10-08)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.8](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.7...%40kong-ui-public%2Ffreeform%400.3.8) (2026-10-07)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.7](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.6...%40kong-ui-public%2Ffreeform%400.3.7) (2026-10-01)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.6](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.4...%40kong-ui-public%2Ffreeform%400.3.6) (2026-09-30)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.5](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.4...%40kong-ui-public%2Ffreeform%400.3.5) (2026-09-29)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.3...%40kong-ui-public%2Ffreeform%400.3.4) (2026-09-28)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.2...%40kong-ui-public%2Ffreeform%400.3.3) (2026-09-24)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.1...%40kong-ui-public%2Ffreeform%400.3.2) (2026-09-24)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.3.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.3.0...%40kong-ui-public%2Ffreeform%400.3.1) (2026-09-24)

**Note:** Version bump only for package @kong-ui-public/freeform





# [0.3.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.2.0...%40kong-ui-public%2Ffreeform%400.3.0) (2026-09-22)

### Features

* **freeform:** version compatibility (part 2) ([#3857](https://github.com/Kong/public-ui-components/issues/3857)) ([59f211b](https://github.com/Kong/public-ui-components/commit/59f211b6f10637c9c7883382bf3e97dfd5972196))


# [0.2.0](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.1.5...%40kong-ui-public%2Ffreeform%400.2.0) (2026-09-22)

### Features

* **freeform:** version compatibility (part 1) ([#3847](https://github.com/Kong/public-ui-components/issues/3847)) ([d23f4ab](https://github.com/Kong/public-ui-components/commit/d23f4ab4cdc81a35a9691610423999dfed9df9c5))


## [0.1.5](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.1.4...%40kong-ui-public%2Ffreeform%400.1.5) (2026-09-22)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.1.4](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.1.3...%40kong-ui-public%2Ffreeform%400.1.4) (2026-09-21)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.1.3](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.1.2...%40kong-ui-public%2Ffreeform%400.1.3) (2026-09-17)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.1.2](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.1.1...%40kong-ui-public%2Ffreeform%400.1.2) (2026-09-14)

**Note:** Version bump only for package @kong-ui-public/freeform





## [0.1.1](https://github.com/Kong/public-ui-components/compare/%40kong-ui-public%2Ffreeform%400.1.0...%40kong-ui-public%2Ffreeform%400.1.1) (2026-09-10)

**Note:** Version bump only for package @kong-ui-public/freeform





# 0.1.0 (2026-09-09)

### Features

* **freeform:** scaffold new blank package ([#3771](https://github.com/Kong/public-ui-components/issues/3771)) ([c653f1a](https://github.com/Kong/public-ui-components/commit/c653f1ade28a5144d95736702b55ba977cb72695))
