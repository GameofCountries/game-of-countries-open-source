# Game of Countries data notice

**2024 public edition · Game of Countries.** The
[MIT licence](https://github.com/GameofCountries/game-of-countries-open-source/blob/main/LICENSE)
covers all original material the project owns in this public edition.
“Software” in that licence includes the code, guides, educational text,
questions, explanations, original labels and the project’s own selection
and arrangement of data. Keep the copyright and permission notices with
copies or substantial portions of this material.

Third-party data, maps, fonts, flags, libraries and other material keep
their own terms. Retain the applicable credits, source links, notices and
modification history when sharing these files. The project claims no
exclusive rights in individual facts. The licences do not imply endorsement.
The game and its calculations are provided without warranty.

The game selects countries and years, shortens labels, groups products, converts units,
rounds figures and calculates shares, ranks, changes and per-person measures. See
[source metadata](../data/out/2024/meta.json) and each record's source, unit, year and flags. Estimates and earlier years occur. Names and boundaries imply no
position on legal status.

## Data credits

- **Goods.** [CEPII BACI](https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/baci_webpage.html)
  database (Gaulier and Zignago, 2010), HS22 version 202601, updated 22 January 2026.
  [Etalab Open Licence 2.0](https://www.data.gouv.fr/pages/legal/licences/etalab-2.0).
  Code 490 is used as a proxy for Taiwan and can include other trade. HS 2022 is the World Customs Organization’s
  classification. The game uses numeric product codes and its own short names. The
  official chapter and heading descriptions are omitted.
- **Population by age and sex.** Copyright © 2024 by United Nations. United Nations,
  Department of Economic and Social Affairs, Population Division (2024).
  [World Population Prospects 2024, Online Edition](https://population.un.org/wpp/).
  [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/). Five-year age bands
  converted from thousands to people and used to estimate shares and median age.
- **Indicators.** The World Bank: [World Development Indicators](https://data.worldbank.org/)
  and [Human Capital Index](https://databank.worldbank.org/metadataglossary/human-capital-index/series/HD.HCI.OVRL).
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and
  [dataset terms](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets).
  Preserve credit to the Bank, dataset and [underlying providers](#world-bank-indicator-credits).
  The [World Bank country API](https://datahelpdesk.worldbank.org/knowledgebase/articles/898590-country-api-queries)
  supplies capital and alternative country names. Anyone redistributing these data must
  pass on the same acknowledgement requirement. The Bank has not endorsed this project.
- **Land.** FAO. 2026. FAOSTAT: Land Cover. Accessed on 19 December 2026.
  [https://www.fao.org/faostat/en/#data/LC](https://www.fao.org/faostat/en/#data/LC)
  Licence: [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/).
  The [additional FAO terms](https://www.fao.org/contact-us/terms/db-terms-of-use)
  prohibit using the data to promote a commercial enterprise, product or service.
  The game sums the 2022 CCI_LC classes excluding inland water for Taiwan's land
  area and uses that area to compute population density.
- **Solar potential and employment.** World Bank (ESMAP) and Solargis,
  [Global Photovoltaic Power Potential by Country](https://datacatalog.worldbank.org/search/dataset/0038379),
  2020. [ILO modelled estimates](https://ilostat.ilo.org/databases/iloest/description/),
  [ILOSTAT](https://www.ilo.org/rights-and-permissions), EMP_2EMP_SEX_ECO_NB_A.
  The game groups the employment estimates into 14 categories. Both datasets use
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

  > This is an adaptation of a copyrighted work of the International Labour Organization
  > (ILO). This adaptation has not been prepared, reviewed or endorsed by the ILO and
  > should not be considered an official ILO adaptation. The ILO disclaims all
  > responsibility for its content and accuracy. Responsibility rests solely with the
  > author or authors of the adaptation.

- **Electricity and carbon.** [Ember, Yearly Electricity Data](https://ember-energy.org/data/yearly-electricity-data/).
  Andrew, R. M. and Peters, G. P., [The Global Carbon Project's fossil CO₂ emissions dataset,
  2026v11](https://doi.org/10.5281/zenodo.23667912).
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Energy.** Source: [U.S. Energy Information Administration](https://www.eia.gov/international/data/),
  (November 2026). International Energy Data, annual primary energy production and
  consumption converted from quadrillion Btu to TWh. [Public domain for US government
  work](https://www.eia.gov/about/copyrights_reuse.php). For 101 countries this edition
  omits the fuel mix and oil self-sufficiency because the oil consumption record credits
  another provider. Totals come from the EIA's own total rows. Missing breakdowns are
  unknown, never zero.
- **Electricity in final energy.**
  [UNdata, United Nations Statistics Division, Energy Balances](https://unstats.un.org/unsd/energystats/dataPortal/).
  Electricity shares calculated from final energy consumption.
  [UNdata requires attribution](https://data.un.org/legacy/Host.aspx?Content=UNdataUse).
- **Map and location points.** Made with [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/),
  public domain. Boundaries simplified for display. See the separate
  [third-party notices](../web/public/THIRD_PARTY_NOTICES.txt) for flags, fonts and React.

## Compare

The 542 questions in `data/out/2024/compare.json` include the two displayed
figures, the correct country, our explanation, credits and applicable notes and
product labels. Keep the credits with the questions. We pair countries, compare
shares and changes and round figures for display. See each question for dates.
Some comparisons use historical figures, including Ember electricity data from
2000, World Development Indicators from 2000 and cumulative fossil CO₂ emissions
from 1850 to 2024. The provider terms above also apply to these earlier years.
Energy comparisons from EIA use coal and natural gas only.

Two additional sources supply individual services and industry figures for 2024.

- [United Nations Trade and Development Data Hub](https://unctadstat.unctad.org/datacentre/dataviewer/US.TradeServCatTotal),
  services by category (BPM6), US.TradeServCatTotal. Figures in current US dollars
  and calculated shares. [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/)
  and [attribution terms](https://unctadstat.unctad.org/EN/About.html#TERMS_OF_USE).
- [UNdata, United Nations Statistics Division, National Accounts Main Aggregates](https://data.un.org/Data.aspx?d=SNAAMA&f=grID%3A201%3BcurrID%3AUSD%3BpcFlag%3Afalse),
  value added by economic activity at current prices in US dollars.
  [Credit UNdata when redistributing](https://data.un.org/legacy/Host.aspx?Content=UNdataUse).

## World Bank indicator credits

Read the `Source` field in the [series metadata](https://api.worldbank.org/v2/sources/2/series/NY.GDP.MKTP.CD/metadata?format=json)
for the applicable contributors. Substitute the indicator code in the URL or use the
linked individual records below. The contributors vary by indicator.

| Indicators | Providers |
| --- | --- |
| GDP, GDP per person and growth, trade, external balance (including [USD](https://data.worldbank.org/indicator/NE.RSB.GNFS.CD)), sector shares | National statistical offices, central banks, OECD and World Bank staff estimates |
| Population, age shares, life expectancy and urbanisation | UN Population Division, UN Statistics Division, national statistical offices and Eurostat |
| Enrolment and literacy | UNESCO Institute for Statistics |
| [Human capital](https://databank.worldbank.org/metadataglossary/human-capital-index/series/HD.HCI.OVRL), electricity access and resource rents (including [forest](https://data.worldbank.org/indicator/NY.GDP.FRST.RT.ZS)) | World Bank staff, SDG 7.1.1 Electrification Dataset and The Changing Wealth of Nations |
| Renewables in final energy | International Energy Agency, Energy Statistics Data Browser |
| Agricultural land, forest, area and freshwater | FAO, FAOSTAT and AQUASTAT |
| Current account balance ([% of GDP](https://data.worldbank.org/indicator/BN.CAB.XOKA.GD.ZS), [USD](https://data.worldbank.org/indicator/BN.CAB.XOKA.CD)) | IMF, World Bank and OECD |
| Remittances and tourism receipts | World Bank, IMF, OECD and UN Tourism |

## Taiwan national accounts

> Directorate-General of Budget, Accounting and Statistics (DGBAS), Taiwan, 2026.
> [National Accounts, Principal Figures (2008 SNA)](https://eng.stat.gov.tw/cp.aspx?n=2334),
> 27 November 2026 edition. Average population, nominal GDP and GDP per person.
> Available under [Open Government Data License, version 1.0](https://data.gov.tw/en/license).
> Game of Countries converted GDP from millions of US dollars to dollars and calculated
> density and per-person energy and emissions measures using the population figures.

## Scope

These notices cover the selected reference tables and derived data in this edition.
They do not license raw downloads or future refreshes. The [software and asset
notices](../web/public/THIRD_PARTY_NOTICES.txt) accompany redistributed builds.
Retain the licence files with the fonts. No trademarks, logos of providers or rights
to present a fork as the official game are granted by the data licences.
